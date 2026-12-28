/** Who leaves a run and when it is won (#2971), read every frame off the spawner's tally (`spawnRun.ts`): nothing here allocates. */
import type { EnemyType } from '@/types/level'
import { FOLLOWS_RIDER, LEAVES_UNSEEN, LEAVES_WITH_BOSS, outOfReach, tooFarToFlyBack, type RunReach } from '@/levels/bossWin'
import { indexAtT } from '@/track/arcLength.hot'
import type { TowMechanic } from '@/track/mechanics'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Vec3 } from '@/utils/vec3'
import { ENEMY_SILHOUETTE, maxReadableDistance } from '../enemies/enemyReadability'
import type { SpawnRun } from './spawnRun'

/** Seconds between looks for enemies gone out of the rest of the run's reach (`LEAVES_UNSEEN`, #2173). */
export const LEAVE_CHECK_SECONDS = 0.5
/** Seconds between boss-win checks once the boss is beaten (#983). */
export const CLEAR_CHECK_SECONDS = 0.25

interface Target {
  id: string
  getPosition: () => Vec3
}
type Types = ReadonlyMap<string, EnemyType>

/** Whether to look for leavers now; the next look is set. */
export function leaveCheckDue(run: SpawnRun, levelTime: number): boolean {
  if (levelTime < run.nextLeaveCheck) return false
  run.nextLeaveCheck = levelTime + LEAVE_CHECK_SECONDS
  return true
}

/**
 * Whether to look for a win now: the boss is beaten and the run not cleared yet; the next look is set. Beaten over the tow,
 * the run waits for the car to be set down on the rails, where the blimp lets go and crashes (#1890).
 */
export function clearCheckDue(run: SpawnRun, levelTime: number, t: number, tow: Pick<TowMechanic, 'from' | 'to'> | undefined): boolean {
  if (run.cleared || !run.bossBeaten || levelTime < run.nextClearCheck) return false
  run.nextClearCheck = levelTime + CLEAR_CHECK_SECONDS
  return !(tow && t >= tow.from && t < tow.to)
}

/** Whether the rest of the run never has an enemy of `type` at `p` in range, in view and in sight. */
function unreachable(type: EnemyType, p: Vec3, reach: RunReach, ground: HeightFunction, eye: Vec3, t: number, levelTime: number): boolean {
  const eyeLift = Math.max(0, eye.y - reach.table.y[indexAtT(reach.table, t)])
  return outOfReach(p, ENEMY_SILHOUETTE[type], reach, ground, eyeLift, t, levelTime, maxReadableDistance(type))
}

/** Marks the enemies that leave once out of reach (`LEAVES_UNSEEN`, #2173) as leaving: they slip away. */
export function markLeavers(
  run: SpawnRun, targets: readonly Target[], types: Types, reach: RunReach, ground: HeightFunction, eye: Vec3, t: number, levelTime: number,
): void {
  for (let i = 0; i < targets.length; i++) {
    const type = types.get(targets[i].id)
    if (type && LEAVES_UNSEEN.has(type) && unreachable(type, targets[i].getPosition(), reach, ground, eye, t, levelTime)) run.leaving.add(targets[i].id)
  }
}

/**
 * How many counted enemies still up count as gone for the boss win: those that leave with the boss, and those out of the
 * rest of the run's reach (#983), a follower only when it is also too far behind to fly back before the run ends (#1124).
 */
export function countGone(
  run: SpawnRun, targets: readonly Target[], types: Types, reach: RunReach, ground: HeightFunction, eye: Vec3, t: number, levelTime: number,
): number {
  let gone = 0
  for (let i = 0; i < targets.length; i++) {
    const type = types.get(targets[i].id) ?? run.joinedTypes.get(targets[i].id)
    if (!type) continue
    const p = targets[i].getPosition()
    if (LEAVES_WITH_BOSS.has(type) || (unreachable(type, p, reach, ground, eye, t, levelTime) &&
      (!FOLLOWS_RIDER.has(type) || tooFarToFlyBack(Math.hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z), levelTime)))) gone++
  }
  return gone
}
