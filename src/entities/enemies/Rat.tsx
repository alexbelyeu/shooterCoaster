import { useCallback, useContext, useRef } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import type { KillBonus } from './killPop'
import { useEnemyRandom } from './enemyRandom'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { flipAt } from '../spawning/padFlight.hot'
import { FLIPPED } from '@/levels/scoring'
import { RAT_BODY_GEO, RAT_FEET_Y, RAT_HUNT_MAT, RAT_MAT, RAT_SNOUT_GEO, RAT_SNOUT_PIVOT, RAT_TAIL_GEO, RAT_TAIL_PIVOT } from './gymEnemyAssets'
import { MAT_DIVE, newRatPose, RAT_CYCLE, ratPose } from './ratMotion.hot'
import { useSlipAway } from './useSlipAway'
import { footprintGround } from './footprintGround.hot'
import { useBelayHunt } from './useBelayHunt'
import { tintHunter } from './huntTint.hot'

const RAT_SCALE = 12
/** Lifts the rat's feet onto the ground, not into it (#1751). */
const RAT_FEET = -RAT_FEET_Y * RAT_SCALE
/** About half its length: it stands on the highest ground that far round it, so it never noses into a mat's edge. */
const RAT_REACH = 2.5 * RAT_SCALE
/** World units the body lifts at the top of a stride. */
const HOP = 2
const NOSE_TWITCH = 0.14
const TAIL_SWISH = 0.45
/** Radians a second a flipped rat turns head over heels in the air. */
const TUMBLE = 7
const FLIPPED_BONUS: KillBonus = { points: FLIPPED.score, label: FLIPPED.label }
/** A crash pad rat's stages: sat on its pad, in the air, running. */
const [SIT, FLY, RUN] = [0, 1, 2]

/**
 * A cartoon New York rat (#515): scurries over the ground in quick dashes (`ratMotion.hot.ts`), nose twitching, tail swishing,
 * and dives under the mats if not shot in time (`MAT_DIVE`). One that lands near a climber runs at them first (`useBelayHunt`, #1391), magenta (`huntTint.hot.ts`, #3210).
 * One with a crash `pad` (#1394, `spawning/padFlight.hot.ts`) sits there until its pad is opened, flies off it tumbling, worth
 * `FLIPPED` more while in the air, and runs from where it lands.
 */
export default function Rat(props: EnemyProps) {
  // A random start in the dash cycle, so a wave's rats don't dart in step.
  const { base, phase } = useEnemyRandom(props.id, (rng) => ({ base: rng() * Math.PI * 2, phase: rng() * RAT_CYCLE }))
  const heightFn = useContext(TerrainContext)
  const pose = useRef(newRatPose()).current
  const startedAt = useRef<number | null>(null)
  const heading = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const snout = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  // Two clocks (#1552): one for sitting on its pad, and its run's own, so a rat flipped late lands with a whole `MAT_DIVE` to go.
  const sitDive = useSlipAway(MAT_DIVE)
  const dive = useSlipAway(MAT_DIVE)
  const belay = useBelayHunt(props.id, null)
  const { pad } = props
  /** A wave drawn larger (`EnemyWave.scale`, level 6's stare rats) stands on its own bigger feet. */
  const size = props.scale ?? 1
  /** Its crash pad's flight: the stage, when its pad opened, and where its run starts once landed (it runs from its spawn without a pad). */
  const flip = useRef({ stage: pad ? SIT : RUN, at: 0, from: new THREE.Vector3() }).current

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      startedAt.current ??= time
      if (pad && flip.stage === SIT && pad.opened()) {
        flip.stage = FLY
        flip.at = time
      }
      if (pad && flip.stage === FLY && flipAt(pad.flight, time - flip.at, mesh.position)) {
        // It runs on from where it landed: its dash cycle picks up at `phase`, so take that pose's offset off.
        flip.stage = RUN
        startedAt.current = time
        ratPose(base, phase, pose)
        flip.from.set(mesh.position.x - pose.x, 0, mesh.position.z - pose.z)
      }
      ratPose(base, time - startedAt.current + phase, pose)
      const run = flip.stage === RUN
      let hunting = false
      if (run) {
        const from = pad ? flip.from : spawnPos
        mesh.position.x = from.x + pose.x
        mesh.position.z = from.z + pose.z
        // Hunting a climber (#1391), it runs at them instead of diving.
        hunting = belay.step(mesh.position, time, true) === 'hunting'
        mesh.position.y = footprintGround(heightFn, mesh.position.x, mesh.position.z, RAT_REACH * size) + RAT_FEET * size
        const under = hunting ? 0 : dive(mesh.position, time)
        if (under < 0) return 'escaped'
        mesh.position.y -= under
      } else if (flip.stage === SIT) {
        // Sat on a pad no one opens, it slips away as the pit's other rats do (`MAT_DIVE`), not waiting out the boss.
        mesh.position.copy(spawnPos)
        const under = sitDive(mesh.position, time)
        if (under < 0) return 'escaped'
        mesh.position.y -= under
      }
      if (heading.current) heading.current.rotation.y = run ? pose.heading : base
      if (body.current) {
        body.current.position.y = run ? pose.hop * HOP : 0
        tintHunter(body.current, RAT_MAT, RAT_HUNT_MAT, hunting, time)
        body.current.rotation.x = flip.stage === FLY ? (time - flip.at) * TUMBLE : 0
      }
      if (snout.current) snout.current.rotation.x = pose.nose * NOSE_TWITCH
      if (tail.current) tail.current.rotation.y = pose.tail * TAIL_SWISH
    },
    [base, phase, heightFn, pose, sitDive, dive, flip, pad, belay, size],
  )
  const killBonus = useCallback(() => (flip.stage === FLY ? FLIPPED_BONUS : null), [flip])

  return (
    <EnemyBase {...props} feet={RAT_FEET * size} updatePosition={updatePosition} killBonus={killBonus} onHit={belay.shot}>
      <group ref={heading} rotation={[0, base, 0]}>
        <group ref={body} scale={RAT_SCALE}>
          <mesh geometry={RAT_BODY_GEO} material={RAT_MAT} />
          <group ref={snout} position={RAT_SNOUT_PIVOT}>
            <mesh geometry={RAT_SNOUT_GEO} material={RAT_MAT} />
          </group>
          <group ref={tail} position={RAT_TAIL_PIVOT}>
            <mesh geometry={RAT_TAIL_GEO} material={RAT_MAT} />
          </group>
        </group>
      </group>
    </EnemyBase>
  )
}
