import { useCallback, useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { useMarch } from './useMarch'
import { SEA_DIVE } from './seaDive.hot'
import { FFISH_GEO, FFISH_MAT, FFISH_WING_GEO, FFISH_WING_MAT, SHOAL_SHIMMER_GEO, SHOAL_SHIMMER_MAT } from './oceanEnemyAssets'
import { useSeaDive } from './useSeaDive'
import { gameTime } from '@/core/gameClock'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { DEATH_STYLES } from '@/effects/deathStyles'
import { waterWaveY } from '@/levels/environments/shared/waterWaves'
import { SHOAL, SHOAL_FLEE, SHOAL_STAGE, awayProgress, createShoalFish, fleeHeading, join, leave, shoalStep } from './shoalFlee.hot'

const GRAVITY = 0.08
/** A waiting fish's shimmer: its patch's half-length and half-width on the water, and how far it drifts as it slips away. */
const SHIMMER_LONG = 34
const SHIMMER_WIDE = 22
const AWAY_DRIFT = 60

/**
 * A flying fish in three draw calls: its painted body (lathe body and belly, dorsal fin, forked tail, eyes) and two
 * swept-back wing-fins. Leaps in parabolic arcs, wings spread when airborne, folded when submerged; left too long, it
 * leaps no more and swims away under the surface (`useSeaDive`). One of a `shoal` (#1614, `shoalFlee.hot.ts`) waits under
 * the water first, a dark shimmer and no target: a shark that comes near sets it off in a high leap fanned ahead of the
 * shark; left alone it slips away, gone unseen.
 */
export default function FlyingFish(props: EnemyProps) {
  // One speed for the whole school, or it strings out.
  const { heading, moving } = useMarch(props.motion)
  const own = useEnemyRandom(props.id, (rng) => ({
    angle: rng() * Math.PI * 2, speed: 0.8 + rng() * 0.5, launchSpeed: 1.5 + rng() * 1.0, leap: rng() * 2 - 1, rng,
  }))
  const moveAngle = heading ?? own.angle
  const moveSpeed = heading === undefined ? own.speed : 1
  const { launchSpeed, rng } = own
  const leftWingRef = useRef<THREE.Group>(null)
  const rightWingRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const vyRef = useRef(launchSpeed)
  const submergedTime = useRef(0)
  const dive = useSeaDive('flyingFish', props.onEscape !== undefined)
  const underFor = useRef(0)

  const { id, onEscape, spawnPosition } = props
  const [fish] = useState(() => (props.shoal ? createShoalFish(spawnPosition.x, spawnPosition.z) : null))
  useEffect(() => {
    if (!fish) return
    join(SHOAL, fish)
    return () => leave(SHOAL, fish)
  }, [fish])
  // Fleeing: its heading and its run, a burst's first leap's until it is back in the water.
  const flee = useRef<number | null>(null)
  const run = useRef(1)
  const shimmerRef = useRef<THREE.Mesh>(null)

  const release = useCallback((): 'wait' | 'go' | 'gone' => {
    const stage = shoalStep(fish!, gameTime())
    if (stage === SHOAL_STAGE.burst) return 'go'
    if (stage === SHOAL_STAGE.away && awayProgress(fish!, gameTime()) >= 1) {
      onEscape?.(id)
      return 'gone'
    }
    return 'wait'
  }, [fish, id, onEscape])

  useFrame(({ clock }) => {
    const shimmer = shimmerRef.current
    if (!fish || !shimmer) return
    const time = gameTime()
    const away = awayProgress(fish, time)
    const waiting = fish.stage !== SHOAL_STAGE.burst && away < 1
    shimmer.visible = waiting
    if (!waiting) return
    const t = clock.elapsedTime
    SHOAL_SHIMMER_MAT.uniforms.uTime.value = t
    const x = fish.x + Math.cos(moveAngle) * AWAY_DRIFT * away
    const z = fish.z + Math.sin(moveAngle) * AWAY_DRIFT * away
    const breathe = 1 + 0.12 * Math.sin(t * 2.3 + own.leap * 3)
    shimmer.position.set(x, waterWaveY(x, z, t) + 0.8, z)
    shimmer.scale.set(SHIMMER_LONG * breathe * (1 - away), 1, SHIMMER_WIDE * (1 - away * 0.5))
  })

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      if (fish && flee.current === null) {
        // The burst: off ahead of the shark in a high leap, out of a splash where the shark set it off.
        flee.current = fleeHeading(fish)
        run.current = SHOAL_FLEE.leapRun
        vyRef.current = SHOAL_FLEE.leapRise + SHOAL_FLEE.leapRiseJitter * own.leap
        if (bodyRef.current) bodyRef.current.rotation.y = -flee.current + Math.PI / 2
        if (fish.first) getExplosionPool()?.explode(mesh.position, DEATH_STYLES.shark)
      }
      const angle = flee.current ?? moveAngle
      const sunk = dive(mesh, time)
      const speed = flee.current !== null ? run.current : moving() ? moveSpeed : 0
      mesh.position.x += Math.cos(angle) * speed * dt
      mesh.position.z += Math.sin(angle) * speed * dt

      vyRef.current -= GRAVITY * dt
      mesh.position.y += vyRef.current * dt

      const inWater = mesh.position.y < WATER_Y

      if (inWater && sunk > 0) {
        // Its last splash: under and away.
        vyRef.current = 0
        underFor.current += delta
        mesh.position.y = WATER_Y - (underFor.current / SEA_DIVE.diveS) * SEA_DIVE.depth
        if (underFor.current >= SEA_DIVE.diveS) return 'escaped' as const
      } else if (inWater) {
        mesh.position.y = WATER_Y
        run.current = 1
        submergedTime.current += delta
        if (submergedTime.current > 0.3 + rng() * 0.4) {
          vyRef.current = launchSpeed * (0.8 + rng() * 0.4)
          submergedTime.current = 0
        } else {
          vyRef.current = 0
        }
      }

      // Wing-fins: spread when airborne, fold when in water
      const wingSpread = inWater ? 0.8 : 0
      if (leftWingRef.current) leftWingRef.current.rotation.z = wingSpread
      if (rightWingRef.current) rightWingRef.current.rotation.z = -wingSpread

      // Slight body pitch based on vertical velocity
      if (bodyRef.current) {
        bodyRef.current.rotation.x = THREE.MathUtils.clamp(vyRef.current * -0.15, -0.4, 0.4)
      }
    },
    [moveAngle, moveSpeed, moving, launchSpeed, dive, fish, own.leap, rng],
  )

  return (
    <>
      {fish && <mesh ref={shimmerRef} geometry={SHOAL_SHIMMER_GEO} material={SHOAL_SHIMMER_MAT} position={[spawnPosition.x, WATER_Y, spawnPosition.z]} rotation={[0, -moveAngle, 0]} />}
      <EnemyBase {...props} entry={fish ? undefined : props.entry} release={fish ? release : undefined} updatePosition={updatePosition}>
        <group ref={bodyRef} scale={[8, 8, 8]} rotation={[0, -moveAngle + Math.PI / 2, 0]}>
          <mesh geometry={FFISH_GEO} material={FFISH_MAT} />

          {/* Left wing-fin */}
          <group ref={leftWingRef} position={[-1, 0, 0.5]}>
            <mesh geometry={FFISH_WING_GEO} material={FFISH_WING_MAT} scale={[-1, 1, 1]} />
          </group>

          {/* Right wing-fin */}
          <group ref={rightWingRef} position={[1, 0, 0.5]}>
            <mesh geometry={FFISH_WING_GEO} material={FFISH_WING_MAT} />
          </group>
        </group>
      </EnemyBase>
    </>
  )
}
