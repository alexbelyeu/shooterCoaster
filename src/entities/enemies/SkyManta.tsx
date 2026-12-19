import { useCallback, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { GLIDE, LEAN, SHUDDER, TELL, tellAt, turnToward, wingBeat } from './mantaGlide.hot'
import { KITE_MAT, MANTA_BODY_GEO, MANTA_FLEET, MANTA_WING_FLEET, MANTA_WING_GEO } from './skyEnemyAssets'
import { MANTA_SINK } from './slipAway.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

/**
 * A sky manta (brief: docs/art/ENEMIES.md, #1344): what lives under Sky Harbour's cloud sea. A wave rises out of the hole
 * once the clouds part (a `line` formation's entry comes up out of the floor), then each loops slowly under the track,
 * banking into the turn, its wings beating slowly; on its tell it turns to the car and rears up, its gold belly to the rider.
 * Left too long once seen it sinks back down through the hole, unscored (`MANTA_SINK`). Shot, its wings snap down.
 */
export default function SkyManta(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng(),
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const wings = useRef<THREE.Group[]>([])
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(MANTA_SINK)
  const startAngle = useRef<number | null>(null)
  const seats = [useFleetSeat(MANTA_FLEET), useFleetSeat(MANTA_WING_FLEET), useFleetSeat(MANTA_WING_FLEET)]

  const flap = useCallback((angle: number) => {
    for (const wing of wings.current) wing.rotation.z = angle
  }, [])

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
      flap(wingBeat(time, phase * 2 * Math.PI))
    },
    [phase, hand, flee, camera, flap],
  )

  const onHit = useCallback(() => flap(SHUDDER), [flap])

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit}>
      <group ref={modelRef} scale={11} rotation-order="YXZ">
        <mesh ref={seats[0]} geometry={MANTA_BODY_GEO} material={KITE_MAT} />
        {[0, 1].map((i) => (
          // Hinged on the body; the left wing is the right one turned half round (symmetric fore and aft).
          <group key={i} position-x={i ? -1.2 : 1.2} rotation-y={i * Math.PI}>
            <group ref={(g) => { if (g) wings.current[i] = g }}>
              <mesh ref={seats[1 + i]} geometry={MANTA_WING_GEO} material={KITE_MAT} />
            </group>
          </group>
        ))}
      </group>
    </EnemyBase>
  )
}
