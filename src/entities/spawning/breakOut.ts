import type { Vec3 } from '@/utils/vec3'
import type { RideAhead } from './spawnPlacement'

/**
 * A wave that breaks out of the world (#1382: level 4's Thaw, snowmen frozen in the ice cave's walls): each member waits
 * unseen in its slot, then leaps from it to the floor ahead as the rider reaches the slot's `breakS`. The biome lays the
 * slots (`BiomeDefinition.breakOut`) and draws what waits in them; this places a wave on them.
 */
export interface BreakOutSlot {
  /** Where it waits (the frozen shape's centre) and where it leaps from. */
  from: Vec3
  /** Where it lands, standing on the floor (a ground enemy's height over it). */
  to: Vec3
  /** The rider's arc distance as it breaks out. */
  breakS: number
}

/** Seconds of the leap from the slot to the floor: unshootable until it lands (`EnemyBase`'s entry). */
export const BREAK_OUT_SECONDS = 1.2

/** A rider this far past a slot's `breakS` when the wave arrives still meets it, breaking out at once. */
const LATE = 200

/** Seconds after the wave arrives until the rider has ridden `ahead` arc units (its ride profile, `ride.riddenAfter`). */
export function secondsToRide(ride: RideAhead, ahead: number): number {
  if (ahead <= 0 || !ride.riddenAfter) return 0
  let lo = 0
  let hi = 60
  if (ride.riddenAfter(hi) < ahead) return hi
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (ride.riddenAfter(mid) < ahead) lo = mid
    else hi = mid
  }
  return hi
}

/**
 * A wave of `count` on the slots the rider comes to next (ordered by `breakS`; the last `count` once past them all): which
 * slot each takes, and how long it waits before it breaks out, timed so it does as the rider reaches its `breakS`.
 */
export function placeBreakOut(
  slots: readonly BreakOutSlot[], riderS: number, count: number, ride: RideAhead,
): { slot: number; after: number }[] {
  const order = slots.map((_, i) => i).sort((a, b) => slots[a].breakS - slots[b].breakS)
  const next = order.findIndex((i) => slots[i].breakS + LATE >= riderS)
  const first = Math.max(0, Math.min(next < 0 ? order.length : next, order.length - count))
  return order.slice(first, first + count).map((slot) => ({ slot, after: secondsToRide(ride, slots[slot].breakS - riderS) }))
}
