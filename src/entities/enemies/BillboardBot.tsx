import { useCallback, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { WADDLE_RATE } from './billboardBotMotion'
import { BOT_FLEET, BOT_GEO, BOT_HEIGHT, BOT_MAT } from './cityEnemyAssets'
import { STREET_DROP } from './slipAway.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'
import { streetAxis } from '@/levels/environments/biomes/city/cityLayout'
import { CROSSING, HAND_SECONDS, MARCH_REACH, kerbDx, kerbDz, onCrossing, onRoad, sinceFlip } from '@/levels/environments/biomes/city/crossing'

const SCALE = 8
const HALF_HEIGHT = (BOT_HEIGHT * SCALE) / 2
/** How far it marches up and down its street either way of its spot, and how fast (radians per game second). */
const MARCH = { reach: 16, rate: 0.45 }

/**
 * A billboard bot (brief: docs/art/ENEMIES.md, #963): turned to the rider, it waddles up and down its street. One left
 * too long once the rider has seen it drops through the street, unscored (`STREET_DROP`, #1059). One spawned on Don't Walk's
 * crosswalk (#1405, `crossing.ts`) marches across it instead, and while the signal shows the hand one on a kerb steps into
 * its place in a row out from the kerb and waits, its march and its drop with it, then steps back and goes on.
 */
export default function BillboardBot(props: EnemyProps) {
  const { phase, marchPhase: drawnPhase } = useEnemyRandom(props.id, (rng) => ({
    phase: rng() * Math.PI * 2,
    marchPhase: rng() * Math.PI * 2,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const { x, z } = props.spawnPosition
  const axis = streetAxis(x, z)
  const drop = useSlipAway(STREET_DROP)
  const crossing = onCrossing(x, z)
  const startAlong = Math.max(-1, Math.min(1, (x - CROSSING.x) / MARCH_REACH))
  // Its place in the waiting row, from its spot on the crosswalk (the perch spreads them evenly kerb to kerb)
  const slot = Math.round((startAlong + 1) * 3)
  // Spots spread evenly along the crosswalk spread the march's phases evenly round its cycle, so the file never bunches
  const marchPhase = crossing ? (startAlong + 1) * Math.PI : drawnPhase
  const wait = useRef({ seconds: 0, step: 0 })

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number, moved: number) => {
      const w = wait.current
      let along = 0
      if (crossing) {
        along = Math.sin((time - w.seconds) * MARCH.rate + marchPhase) * MARCH_REACH
        const since = sinceFlip(time)
        if (since >= 0 && since < HAND_SECONDS && !onRoad(along)) {
          w.seconds += moved
          w.step = Math.min(1, w.step + moved)
        } else w.step = Math.max(0, w.step - moved)
      }
      const t = time - w.seconds
      const dropped = drop(mesh.position, t)
      if (dropped < 0) return 'escaped'
      if (crossing) {
        mesh.position.x = CROSSING.x + along + w.step * kerbDx(slot, Math.sign(along))
        mesh.position.z = spawnPos.z + w.step * kerbDz(slot)
      } else {
        const march = Math.sin(t * MARCH.rate + marchPhase) * MARCH.reach
        mesh.position.x = spawnPos.x + (axis === 'x' ? march : 0)
        mesh.position.z = spawnPos.z + (axis === 'z' ? march : 0)
      }
      const step = time * WADDLE_RATE + phase
      mesh.position.y = spawnPos.y + HALF_HEIGHT + Math.abs(Math.sin(step)) * 2 - dropped
      const model = modelRef.current
      if (model) model.rotation.z = Math.cos(step) * 0.12
    },
    [phase, marchPhase, axis, drop, crossing, slot],
  )

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })
  const meshRef = useFleetSeat(BOT_FLEET)

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      {/* Pivots on its feet, so the waddle rocks it foot to foot */}
      <group ref={modelRef} position={[0, -HALF_HEIGHT, 0]}>
        <mesh ref={meshRef} geometry={BOT_GEO} material={BOT_MAT} scale={[SCALE, SCALE, SCALE]} />
      </group>
    </EnemyBase>
  )
}
