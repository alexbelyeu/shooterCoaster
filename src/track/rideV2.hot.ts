/** Per-frame lookups on a v2 ride's plan (`rideV2.ts` builds it): distance, speed, zone and stop by ride time. */
import type { RidePlan } from './rideV2'
import type { SpeedZone } from '@/types/level'

/** The plan's samples per second, one per 60 fps frame. */
export const PLAN_RATE = 60

/** Whether track share `f` (0..1) is inside `zone` (a zone may wrap past the lap's end). */
export function inZone(zone: SpeedZone, f: number): boolean {
  return zone.from <= zone.to ? f >= zone.from && f < zone.to : f >= zone.from || f < zone.to
}

function frameAt(plan: RidePlan, time: number): number {
  return Math.min(Math.max(time * PLAN_RATE, 0), plan.distance.length - 1)
}

/** Arc distance ridden (not wrapped) `time` seconds after GO. */
export function planDistance(plan: RidePlan, time: number): number {
  const last = plan.distance.length - 1
  const x = frameAt(plan, time)
  if (x >= last) return plan.distance[last] + plan.speed[last] * (time - last / PLAN_RATE)
  const i = Math.floor(x)
  return plan.distance[i] + (plan.distance[i + 1] - plan.distance[i]) * (x - i)
}

/** Speed in world units per second `time` seconds after GO. */
export function planSpeed(plan: RidePlan, time: number): number {
  const last = plan.speed.length - 1
  const x = frameAt(plan, time)
  if (x >= last) return plan.speed[last]
  const i = Math.floor(x)
  return plan.speed[i] + (plan.speed[i + 1] - plan.speed[i]) * (x - i)
}

/** The first second the car has ridden `dist` (the inverse of `planDistance`). */
export function planTimeAt(plan: RidePlan, dist: number): number {
  const { distance } = plan
  const last = distance.length - 1
  if (dist <= 0) return 0
  if (dist >= distance[last]) return last / PLAN_RATE + (dist - distance[last]) / plan.speed[last]
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (distance[mid] < dist) lo = mid
    else hi = mid
  }
  return (lo + (dist - distance[lo]) / (distance[hi] - distance[lo])) / PLAN_RATE
}

/** The kind of zone the car is in `time` seconds after GO, or null between zones. */
export function planZoneAt(plan: RidePlan, time: number): SpeedZone['kind'] | null {
  const lap = plan.table.length
  const share = (((planDistance(plan, time) % lap) + lap) % lap) / lap
  for (const zone of plan.zones) if (inZone(zone, share)) return zone.kind
  return null
}

/** Seconds after a stop's end that still read as its end (share 1): the car is still on the stop, not moving on it (#719). */
const STOP_END_SLACK = 1e-6

/** How far through a stop the car is `time` seconds after GO (0..1), or -1 while it isn't stopped. */
export function planStopShare(plan: RidePlan, time: number): number {
  for (const stop of plan.stops) {
    if (time < stop.start) return -1
    if (time < stop.end + STOP_END_SLACK) return Math.min((time - stop.start) / (stop.end - stop.start), 1)
  }
  return -1
}
