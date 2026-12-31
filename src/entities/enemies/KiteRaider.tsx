import { useCallback, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { windNow } from '@/combat/crosswind.hot'
import { SLIPSTREAM } from '@/entities/bosses/rocLaunch'
import { KITE_RAIDER_DEATH_STYLE } from '@/effects/worldDeathStyles/sky'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { KITE_FLEET, KITE_GEO, KITE_MAT } from './skyEnemyAssets'
import { KITE_FLEE } from './slipAway.hot'
import { useFleetSeat } from './useFleetSeat'
import { useSlipAway } from './useSlipAway'

/** The kite's swoop round its spot: a wide figure-eight across the wind, a dip and climb, in world units. */
const SWOOP = { x: 60, y: 22, z: 18 } as const
/** Radians of figure-eight per game second. */
const SWOOP_RATE = 0.8
/** A full gust (#1468, `windNow`) drifts it this far downwind across the view (world units) and leans it this far (radians). */
const GUST = { drift: 16, lean: 0.4 } as const

/**
 * A kite raider (brief: docs/art/ENEMIES.md, #1172): a sky pirate hanging under a red diamond kite, swooping a
 * figure-eight on the wind round where it was placed, banking into each swing and leaning back into the wind, its face
 * to the rider; a crosswind gust drifts it downwind and leans it over (`GUST`). One left too long once the rider has
 * seen it catches the wind and climbs out of the frame, unscored (`KITE_FLEE`). One the Kite Fortress lets go flies in its
 * `SLIPSTREAM` instead, till it is shot or the fortress falls.
 */
export default function KiteRaider(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng() * Math.PI * 2,
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const flee = useSlipAway(KITE_FLEE)
  /** Where the slipstream was as it joined; null outside the fight. */
  const joined = useRef<THREE.Vector3 | null>(undefined)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      if (joined.current === undefined) joined.current = SLIPSTREAM.live ? SLIPSTREAM.at.clone() : null
      const from = joined.current
      const fled = flee(mesh.position, time, !!from && SLIPSTREAM.live)
      if (fled < 0) return 'escaped'
      const f = time * SWOOP_RATE + phase
      // Downwind is the camera's right in plan, times the gust's sign
      const wind = windNow()
      const right = camera.matrixWorld.elements
      const plan = Math.hypot(right[0], right[2]) || 1
      const drift = (wind * GUST.drift) / plan
      mesh.position.set(
        spawnPos.x + Math.sin(f) * SWOOP.x * hand + right[0] * drift,
        // Dips at the ends of each swing, climbs through the middle
        spawnPos.y + Math.cos(2 * f) * SWOOP.y + fled,
        spawnPos.z + Math.sin(2 * f) * SWOOP.z + right[2] * drift,
      )
      if (from) mesh.position.add(SLIPSTREAM.at).sub(from)
      const model = modelRef.current
      if (model) {
        model.rotation.z = -Math.cos(f) * 0.35 * hand - wind * GUST.lean
        model.rotation.x = -0.28 + Math.sin(2 * f) * 0.08
      }
    },
    [phase, hand, flee, camera],
  )

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })
  const meshRef = useFleetSeat(KITE_FLEET)

  return (
    <EnemyBase {...props} deathStyle={KITE_RAIDER_DEATH_STYLE} updatePosition={updatePosition}>
      <group ref={modelRef} scale={[8, 8, 8]}>
        <mesh ref={meshRef} geometry={KITE_GEO} material={KITE_MAT} />
      </group>
    </EnemyBase>
  )
}
