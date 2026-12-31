import { useCallback, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { SKY_MANTA_DEATH_STYLE } from '@/effects/worldDeathStyles/sky'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { GLIDE, LEAN, TELL, beatAt, tellAt, turnToward } from './mantaGlide.hot'
import { MANTA_FLEET, MANTA_GEO, MANTA_MAT } from './skyEnemyAssets'
import { MANTA_SINK } from './slipAway.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

/**
 * A sky manta (brief: docs/art/ENEMIES.md, #1344): what lives under Sky Harbour's cloud sea. A wave rises out of the hole
 * once the clouds part (a `line` formation's entry comes up out of the floor), then each loops slowly under the track,
 * banking into the turn, a slow beat running out along its wings; on its tell it turns to the car and rears up, its gold belly to the rider.
 * Left too long once seen it sinks back down through the hole, unscored (`MANTA_SINK`). Shot, its wings snap down (`MANTA_GEO`).
 */
export default function SkyManta(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng(),
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(MANTA_SINK)
  const startAngle = useRef<number | null>(null)
  const seat = useFleetSeat(MANTA_FLEET)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      const fled = flee(mesh.position, time)
      if (fled < 0) return 'escaped'
      // A loop through where it rose to, starting there.
      const a = time * GLIDE.rate * hand + phase * 2 * Math.PI
      startAngle.current ??= a
      const a0 = startAngle.current
      const tell = tellAt(time, phase)
      mesh.position.x = spawnPos.x + GLIDE.radius * (Math.cos(a) - Math.cos(a0))
      mesh.position.z = spawnPos.z + GLIDE.radius * (Math.sin(a) - Math.sin(a0))
      mesh.position.y = spawnPos.y + Math.sin(2 * a) * GLIDE.bob + tell * TELL.climb - fled
      const model = modelRef.current
      if (model) {
        // Along the loop (+z forward), turning to the car as it rears. Seen from a little above, a flat manta is a sliver,
        // so as it glides it tips its back `LEAN` of the way toward the car, banked into the turn; rearing, it levels and
        // pitches its belly to the car instead.
        const dx = camera.position.x - mesh.position.x
        const dz = camera.position.z - mesh.position.z
        const toCar = Math.atan2(dx, dz)
        const yaw = turnToward(Math.atan2(-Math.sin(a) * hand, Math.cos(a) * hand), toCar, tell)
        const glide = 1 - tell
        const tip = LEAN * glide * Math.atan2(Math.hypot(dx, dz), camera.position.y - mesh.position.y)
        model.rotation.set(
          tip * Math.cos(toCar - yaw) - TELL.pitch * tell,
          yaw,
          GLIDE.bank * hand * glide - tip * Math.sin(toCar - yaw),
        )
      }
      if (seat.current) seat.current.userData.beat = beatAt(time, phase)
    },
    [phase, hand, flee, camera, seat],
  )

  return (
    <EnemyBase {...props} deathStyle={SKY_MANTA_DEATH_STYLE} updatePosition={updatePosition}>
      <group ref={modelRef} scale={11} rotation-order="YXZ">
        <mesh ref={seat} geometry={MANTA_GEO} material={MANTA_MAT} />
      </group>
    </EnemyBase>
  )
}
