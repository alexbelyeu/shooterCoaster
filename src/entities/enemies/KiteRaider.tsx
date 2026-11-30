import { useCallback, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { KITE_FLEET, KITE_GEO, KITE_MAT } from './SharedEnemyAssets'
import { KITE_FLEE } from './slipAway.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

/** The kite's swoop round its spot: a wide figure-eight across the wind, a dip and climb, in world units. */
const SWOOP = { x: 60, y: 22, z: 18 } as const
/** Radians of figure-eight per game second. */
const SWOOP_RATE = 0.8

/**
 * A kite raider (brief: docs/art/ENEMIES.md, #1172): a sky pirate hanging under a red diamond kite, swooping a
 * figure-eight on the wind round where it was placed, banking into each swing and leaning back into the wind, its face
 * to the rider. One left too long once the rider has seen it catches the wind and climbs out of the frame, unscored
 * (`KITE_FLEE`).
 */
export default function KiteRaider(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng() * Math.PI * 2,
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(KITE_FLEE)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      const fled = flee(mesh.position, time)
      if (fled < 0) return 'escaped'
      const f = time * SWOOP_RATE + phase
      mesh.position.x = spawnPos.x + Math.sin(f) * SWOOP.x * hand
      mesh.position.z = spawnPos.z + Math.sin(2 * f) * SWOOP.z
      // Dips at the ends of each swing, climbs through the middle
      mesh.position.y = spawnPos.y + Math.cos(2 * f) * SWOOP.y + fled
      const model = modelRef.current
      if (model) {
        model.rotation.z = -Math.cos(f) * 0.35 * hand
        model.rotation.x = -0.28 + Math.sin(2 * f) * 0.08
      }
    },
    [phase, hand, flee],
  )

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })
  const meshRef = useFleetSeat(KITE_FLEET)

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group ref={modelRef} scale={[8, 8, 8]}>
        <mesh ref={meshRef} geometry={KITE_GEO} material={KITE_MAT} />
      </group>
    </EnemyBase>
  )
}
