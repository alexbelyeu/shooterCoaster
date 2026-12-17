import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { useMarch } from './useMarch'
import { SEA_DIVE } from './seaDive.hot'
import { FFISH_GEO, FFISH_MAT, FFISH_WING_GEO, FFISH_WING_MAT, SHOAL_SHIMMER_GEO, SHOAL_SHIMMER_MAT } from './oceanEnemyAssets'
import { useSeaDive } from './useSeaDive'
import { gameTime } from '@/core/gameClock'
import { SHOAL, SHOAL_FLEE, createShoalFish, fleeHeading, shoalStep } from './shoalFlee.hot'

const GRAVITY = 0.08
/** Falling, it glides on its wing-fins: gravity at this share. */
const GLIDE = 0.45
/** Chance that touching the water it skips straight off again with a beat of its tail, at this share of its launch. */
const SKIP_CHANCE = 0.5
const SKIP_LIFT = 0.55
/** Wing-fins swept back along the body under the water (radians about y), and lifted a little in a glide. */
const WING_FOLD = 1.2
const WING_DIHEDRAL = 0.12
/** A waiting fish's shimmer patch (half-length, half-width) and its height, just over the swell's highest crest (`waterWaves.ts`, ±6.5). */
const SHIMMER_LONG = 60
const SHIMMER_WIDE = 44
const SHIMMER_Y = WATER_Y + 7

/**
 * A flying fish in three draw calls (brief: docs/art/ENEMIES.md, #1861): its painted body (counter-shaded lathe, dorsal and
 * pelvic fins, forked tail, eyes) and two fanned wing-fins. Leaps, then glides down on its spread wing-fins; touching the
 * water it often skips straight off again, otherwise it folds them back and waits a moment under the surface. Shot, it
 * flips belly-up. Left too long, it leaps no more and swims away under the surface (`useSeaDive`). One of a `shoal` waits as a dark shimmer till a shark sets it off (`shoalFlee.hot.ts`).
 */
export default function FlyingFish(props: EnemyProps) {
  // One speed for the whole school, or it strings out.
  const { heading, moving } = useMarch(props.motion)
  const own = useEnemyRandom(props.id, (rng) => ({
    angle: rng() * Math.PI * 2, speed: 0.8 + rng() * 0.5, launchSpeed: 1.5 + rng() * 1.0, rng,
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
  const flee = useRef<number | null>(null)
  const shimmerRef = useRef<THREE.Mesh>(null)

  // EnemyBase calls this every playing frame, so it also draws the shimmer.
  const release = useCallback(() => {
    const now = gameTime()
    const stage = shoalStep(fish!, now)
    if (stage === 'gone') onEscape?.(id)
    const left = stage === 'wait' ? Math.min(1, SHOAL_FLEE.waitSeconds - (now - fish!.joinedAt)) : 0
    const shimmer = shimmerRef.current
    if (shimmer) {
      shimmer.visible = left > 0
      shimmer.scale.set(SHIMMER_LONG * left, 1, SHIMMER_WIDE * left)
    }
    return stage
  }, [fish, id, onEscape])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      if (fish && flee.current === null) {
        flee.current = fleeHeading(fish)
        vyRef.current = launchSpeed + SHOAL_FLEE.leapLift
        if (bodyRef.current) bodyRef.current.rotation.y = -flee.current + Math.PI / 2
      }
      const angle = flee.current ?? moveAngle
      const sunk = dive(mesh, time)
      const speed = flee.current !== null || moving() ? moveSpeed : 0
      mesh.position.x += Math.cos(angle) * speed * dt
      mesh.position.z += Math.sin(angle) * speed * dt

      const wasUp = mesh.position.y > WATER_Y
      vyRef.current -= GRAVITY * (vyRef.current < 0 ? GLIDE : 1) * dt
      mesh.position.y += vyRef.current * dt

      let inWater = mesh.position.y < WATER_Y
      if (inWater && wasUp && sunk === 0 && rng() < SKIP_CHANCE) {
        mesh.position.y = WATER_Y
        vyRef.current = launchSpeed * SKIP_LIFT
        inWater = false
      }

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

      const fold = inWater ? WING_FOLD : 0
      const lift = inWater ? 0 : WING_DIHEDRAL
      if (leftWingRef.current) leftWingRef.current.rotation.set(0, -fold, -lift)
      if (rightWingRef.current) rightWingRef.current.rotation.set(0, fold, lift)

      if (bodyRef.current) {
        bodyRef.current.rotation.x = THREE.MathUtils.clamp(vyRef.current * -0.15, -0.4, 0.4)
      }
    },
    [moveAngle, moveSpeed, moving, launchSpeed, dive, fish, rng],
  )
  const flip = useCallback(() => void bodyRef.current?.rotation.set(0, bodyRef.current.rotation.y, Math.PI), [])

  return (
    <>
      {fish && <mesh ref={shimmerRef} geometry={SHOAL_SHIMMER_GEO} material={SHOAL_SHIMMER_MAT} position={[spawnPosition.x, SHIMMER_Y, spawnPosition.z]} rotation={[0, -moveAngle, 0]} />}
      <EnemyBase {...props} entry={fish ? undefined : props.entry} release={fish ? release : undefined} updatePosition={updatePosition} onHit={flip}>
        <group ref={bodyRef} scale={[8, 8, 8]} rotation={[0, -moveAngle + Math.PI / 2, 0]}>
          <mesh geometry={FFISH_GEO} material={FFISH_MAT} />

          <group ref={leftWingRef} position={[-0.75, 0.35, 2.3]}>
            <mesh geometry={FFISH_WING_GEO} material={FFISH_WING_MAT} scale={[-1, 1, 1]} />
          </group>

          <group ref={rightWingRef} position={[0.75, 0.35, 2.3]}>
            <mesh geometry={FFISH_WING_GEO} material={FFISH_WING_MAT} />
          </group>
        </group>
      </EnemyBase>
    </>
  )
}
