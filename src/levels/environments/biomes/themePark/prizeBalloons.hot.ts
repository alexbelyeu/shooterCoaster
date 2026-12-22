/** The prize balloons pouring from the beaten Golden Blimp (#2256): when each leaves its hold and how it flies past the car. */
import type { Vector3 } from 'three'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT, indexAtT, tAtDistance } from '@/track/arcLength.hot'
import { bossWinEndsAt } from '@/levels/bossWin'
import { RUN_SECONDS } from '@/levels/pacing'
import { BLIMP_PRIZE } from '@/levels/scoring'

/** They leave evenly from the kill to this long before the run can end (`prizesEndAt`), never closer than `MIN_GAP`: beaten late, the blimp still spills some (seconds). */
export const LAST_LEAVES = 1.3
export const MIN_GAP = 0.1
/** Seconds from the hold to a balloon's place, and its climb all the while and on up as the car passes, units a second. */
export const FLIGHT = 1.7
export const RISE = 55
/** The place: this far on from the point on the rails the car reaches meanwhile (`LEAD`), `SIDE` to `SIDE + SPREAD` units off them. */
const LEAD = 65
const AHEAD = 230
export const SIDE = 45
const SPREAD = 130
/** Under the rails' line, so its climb there brings it up into the view. */
const DROP = 100
export const PRIZE_HIT_RADIUS = 36

/**
 * The soonest a run whose blimp was beaten at `beatenAt` can end (level seconds, #2275): the spawner clears it no sooner
 * than the tow sets the car down (`setDownAt`).
 */
export function prizesEndAt(beatenAt: number, setDownAt: number): number {
  return bossWinEndsAt(Math.max(beatenAt, setDownAt)) ?? RUN_SECONDS
}

/** Seconds after the kill at `beatenAt` that balloon `i` leaves the hold, the run ending at `endsAt` at the soonest. */
export function prizeLeaves(i: number, beatenAt: number, endsAt: number): number {
  return i * Math.max(MIN_GAP, (endsAt - LAST_LEAVES - beatenAt) / (BLIMP_PRIZE.count - 1))
}

/**
 * Balloon `i`'s share of the way out from the middle, of the hold and of the view: -1 (tail, left) … 1 (nose, right),
 * alternate sides, spread by the golden ratio so no two in a row line up.
 */
export function prizeShare(i: number): number {
  return (i % 2 ? -1 : 1) * ((i * 0.618 + 0.3) % 1)
}

/** Balloon `i`'s place, the car now at arc share `t`. */
export function prizePlace(i: number, table: ArcTable, t: number, out: Vector3): Vector3 {
  const { x, y, z } = table
  const a = indexAtT(table, tAtDistance(table, distanceAtT(table, t) + LEAD))
  const dx = x[a + 1] - x[a]
  const dz = z[a + 1] - z[a]
  const k = AHEAD / Math.hypot(dx, dz)
  const share = prizeShare(i)
  const off = (Math.sign(share) * SIDE + SPREAD * share) / AHEAD
  return out.set(x[a] + (dx - dz * off) * k, y[a] + (y[a + 1] - y[a]) * k - DROP, z[a] + (dz + dx * off) * k)
}

/** Where a balloon is `age` s out of the hold at `from`: eased across to its `place`, climbing at `RISE` all the while. */
export function prizeAt(age: number, from: Vector3, place: Vector3, out: Vector3): Vector3 {
  const left = Math.max(0, 1 - age / FLIGHT)
  out.lerpVectors(from, place, 1 - left * left)
  out.y += RISE * age
  return out
}
