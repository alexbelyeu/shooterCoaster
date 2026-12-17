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
import { SHOAL, SHOAL_FLEE, SHOAL_STAGE, createShoalFish, fleeHeading, shoalStep } from './shoalFlee.hot'

const GRAVITY = 0.08
/**
 * A waiting fish's shimmer: its patch's half-length and half-width, and its height, just over the swell's highest crest
 * (`waterWaves.ts`, ±6.5) so no crest hides it; drawn flat, seen from the car's height it reads as on the water.
 */
const SHIMMER_LONG = 34
const SHIMMER_WIDE = 22
const SHIMMER_Y = WATER_Y + 7

/**
 * A flying fish in three draw calls: its painted body (lathe body and belly, dorsal fin, forked tail, eyes) and two
 * swept-back wing-fins. Leaps in parabolic arcs, wings spread when airborne, folded when submerged; left too long, it
 * leaps no more and swims away under the surface (`useSeaDive`). One of a `shoal` (#1614, `shoalFlee.hot.ts`) waits under
 * the water first, a dark shimmer and no target: a shark that comes near sets it off in a high leap fanned ahead of the
 * shark; left alone it shrinks away, gone unseen.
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
    SHOAL.push(fish)
    return () => void SHOAL.splice(SHOAL.indexOf(fish), 1)
  }, [fish])
  // Fleeing: its heading from the burst on.
  const flee = useRef<number | null>(null)
  const shimmerRef = useRef<THREE.Mesh>(null)

  const release = useCallback((): 'wait' | 'go' | 'gone' => {
    const stage = shoalStep(fish!, gameTime())
    if (stage === SHOAL_STAGE.away) onEscape?.(id)
    return stage === SHOAL_STAGE.burst ? 'go' : stage === SHOAL_STAGE.away ? 'gone' : 'wait'
  }, [fish, id, onEscape])

  useFrame(() => {
    const shimmer = shimmerRef.current
    if (!fish || !shimmer) return
    // Shrinking away over its last second.
    const left = Math.min(1, SHOAL_FLEE.waitSeconds - (gameTime() - fish.joinedAt))
    shimmer.visible = fish.stage === SHOAL_STAGE.under && left > 0
    shimmer.scale.set(SHIMMER_LONG * left, 1, SHIMMER_WIDE * left)
  })

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      if (fish && flee.current === null) {
        // The burst: off ahead of the shark in a high leap.
        flee.current = fleeHeading(fish)
        vyRef.current = SHOAL_FLEE.leapRise + SHOAL_FLEE.leapRiseJitter * own.leap
        if (bodyRef.current) bodyRef.current.rotation.y = -flee.current + Math.PI / 2
      }
      const angle = flee.current ?? moveAngle
      const sunk = dive(mesh, time)
      const speed = flee.current !== null || moving() ? moveSpeed : 0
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
      {fish && <mesh ref={shimmerRef} geometry={SHOAL_SHIMMER_GEO} material={SHOAL_SHIMMER_MAT} position={[spawnPosition.x, SHIMMER_Y, spawnPosition.z]} rotation={[0, -moveAngle, 0]} />}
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
