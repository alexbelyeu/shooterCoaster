import { useCallback, useContext, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { footprintGround } from './footprintGround.hot'
import { DUST_BUNNY_GEO, DUST_BUNNY_HUNT_MAT, DUST_BUNNY_MAT, DUST_BUNNY_RADIUS, DUST_BUNNY_REACH, dustBunnyRoll } from './gymEnemyAssets'
import { DUST_BUNNY, dustBunnyCirclePose, dustBunnyDrop, dustBunnyPose, newDustBunnyPose } from './dustBunnyMotion.hot'
import type { SlipAway } from './slipAway.hot'
import { useSlipAway } from './useSlipAway'
import { useBelayHunt } from './useBelayHunt'
import { tintHunter } from './huntTint.hot'

const DUST_BUNNY_SCALE = 10
/**
 * Its centre over the floor at rest, world units: its lowest reach over a bounce, the rolling stray hairs included,
 * plus a little air (#524).
 */
const REST_HEIGHT = (dustBunnyDrop(DUST_BUNNY_REACH) + 0.1) * DUST_BUNNY_SCALE
/** How far out its fluff spreads over the floor at the widest of the squash, world units. */
const FOOTPRINT = DUST_BUNNY_REACH * (1 + DUST_BUNNY.squash / 2) * DUST_BUNNY_SCALE
/** The Flame's updraft carries its perched dust off this long after it lands: the car is in the cave by then, and dust left behind was lost in the flames from 20 s (#2775). */
const PERCH_SECONDS = 9
/** A draught lifts it up out of the frame 4 s after the rider first sees it (#1059). */
export const DUST_DRAUGHT: SlipAway = { near: 1300, seenCos: 0.7, linger: 4, goS: 1.2, distance: 900 }

/**
 * A dust bunny (#515): a fluffy ball of dust and chalk rolling and drifting low over the floor (`dustBunnyMotion.hot.ts`).
 * The fluff rolls; the eyes stay on its front (one mesh, `DUST_BUNNY_GEO`'s morph targets). Given a `floor` (a perch's height,
 * `spawning/perch.ts`), it drifts round a small circle at that height instead.
 */
export default function DustBunny(props: EnemyProps) {
  const { floor } = props
  const { base, phase } = useEnemyRandom(props.id, (rng) => ({ base: rng() * Math.PI * 2, phase: rng() * 2 }))
  const heightFn = useContext(TerrainContext)
  const pose = useRef(newDustBunnyPose()).current
  const startedAt = useRef<number | null>(null)
  const heading = useRef<THREE.Group>(null)
  const ball = useRef<THREE.Group>(null)
  const fluff = useRef<THREE.Mesh>(null)
  // r3f sets the geometry after construction: the mesh only picks up its morph targets here.
  useLayoutEffect(() => fluff.current?.updateMorphTargets(), [])
  const draught = useSlipAway(DUST_DRAUGHT)
  const belay = useBelayHunt(props.id, null)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      startedAt.current ??= time
      if (floor && time - startedAt.current > PERCH_SECONDS) return 'escaped'
      const t = time - startedAt.current + phase
      if (floor) dustBunnyCirclePose(base, DUST_BUNNY_RADIUS * DUST_BUNNY_SCALE, t, pose)
      else dustBunnyPose(base, DUST_BUNNY_RADIUS * DUST_BUNNY_SCALE, t, pose)
      mesh.position.x = spawnPos.x + pose.x
      mesh.position.z = spawnPos.z + pose.z
      // On the floor, one near a climber rolls at them (#1391), magenta (#3210), instead of drifting off.
      const hunting = !floor && belay.step(mesh.position, time, true) === 'hunting'
      // The highest floor under its footprint, not just under its centre: on a slope or at the pit's edge.
      const { x, z } = mesh.position
      const ground = floor ? floor.y : footprintGround(heightFn, x, z, FOOTPRINT)
      mesh.position.y = ground + REST_HEIGHT
      const lifted = hunting ? 0 : draught(mesh.position, time)
      if (lifted < 0) return 'escaped'
      mesh.position.y += lifted
      // The gym's trick.
      mesh.userData.trick = pose.squash
      if (heading.current) heading.current.rotation.y = pose.heading
      if (ball.current) {
        ball.current.position.y = pose.lift * DUST_BUNNY_SCALE
        ball.current.scale.set(1 + pose.squash / 2, 1 - pose.squash, 1 + pose.squash / 2).multiplyScalar(DUST_BUNNY_SCALE)
      }
      if (fluff.current) tintHunter(fluff.current, DUST_BUNNY_MAT, DUST_BUNNY_HUNT_MAT, hunting, time)
      if (fluff.current?.morphTargetInfluences) dustBunnyRoll(fluff.current.morphTargetInfluences, pose.roll)
    },
    [base, phase, heightFn, pose, floor, draught, belay],
  )

  return (
    <EnemyBase {...props} feet={REST_HEIGHT} updatePosition={updatePosition} onHit={belay.shot}>
      <group ref={heading} rotation={[0, base, 0]}>
        <group ref={ball} scale={DUST_BUNNY_SCALE}>
          <mesh ref={fluff} geometry={DUST_BUNNY_GEO} material={DUST_BUNNY_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
