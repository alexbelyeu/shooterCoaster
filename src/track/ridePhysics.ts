import type { ArcTable } from './arcLength'
import { distanceAtT, indexAtT } from './arcLength.hot'
import type { TrackCurve } from './curves/TrackCurve'
import { buildRidePlan, type RidePlan } from './rideV2'
import { planDistance, planTimeAt } from './rideV2.hot'
import { checkMechanics, withMechanics } from './mechanics'
import type { TrackParams } from '@/types/level'
import { advanceRide, PROFILE_RATE, wrap01 } from './ridePhysics.hot'

/**
 * The coaster's speed rule (port of Camera.js updateCamGame), pure: `CoasterCamera` rides it and
 * spawning predicts the ride with it (`rideProfile`). Velocity is track fraction per 60 fps frame.
 * A level with `ride: 'v2'` rides its solved plan instead (`rideV2.ts`, #696). The per-frame step and readings are in
 * `ridePhysics.hot.ts`; this module has the speeds, the setup and the cold predictions (`lapSeconds`, `rideProfile`).
 */

// The 2015 game ran frame-dependent physics at ~30-45 fps: slow the 60 fps port to match, and cap runaway downhill speed.
const SPEED_FACTOR = 0.7
const MAX_VELOCITY_MULT = 5 // max velocity = minRollerSpeed * this

export interface RideSpeeds {
  /** Speed gained per frame per unit of descent (the tangent's -y). */
  roll: number
  min: number
  max: number
  /** The v2 ride's plan: when set, the ride follows it and the fields above are 0, unused. */
  plan?: RidePlan
}

export function rideSpeeds({ rollerSpeed, minRollerSpeed }: { rollerSpeed: number; minRollerSpeed: number }): RideSpeeds {
  return {
    roll: rollerSpeed * SPEED_FACTOR,
    min: minRollerSpeed * SPEED_FACTOR,
    max: minRollerSpeed * MAX_VELOCITY_MULT * SPEED_FACTOR,
  }
}

/**
 * The level's ride: its v2 plan when it opts in (with its mechanics' zones and stops, #699), else today's rule, whose
 * only mechanic is a junction (#702: no zones). Cold: solves the plan (a few ms).
 */
export function rideModel(track: TrackParams, table: ArcTable): RideSpeeds {
  if (track.ride === 'v2') {
    return { roll: 0, min: 0, max: 0, plan: buildRidePlan(table, withMechanics(track.rideV2 ?? {}, track.mechanics, table.length)) }
  }
  if (track.mechanics?.some((m) => m.kind !== 'junction')) throw new Error('ride mechanics need the v2 ride (track.ride: "v2")')
  checkMechanics(track.mechanics)
  return rideSpeeds(track)
}

/** `progress` is the track parameter (0..1, wrapping), `velocity` that per 60 fps frame, `time` seconds ridden since GO. */
export interface RideState {
  progress: number
  velocity: number
  time: number
}

/** The rise of the track's unit tangent at track parameter `t`: what today's rule speeds up or slows down by. */
export type TangentY = (t: number) => number

/** The curve's own tangent (the live ride). */
export function curveTangentY(curve: TrackCurve): TangentY {
  return (t) => curve.getTangentAt(t).y
}

/** The tangent from the arc table's neighbouring samples (spawning's prediction: no curve evaluation per frame). */
export function tableTangentY(table: ArcTable): TangentY {
  const n = table.count - 1
  return (t) => {
    const i = indexAtT(table, t)
    const a = (i - 1 + n) % n
    const b = (i + 1) % n
    const dx = table.x[b] - table.x[a]
    const dy = table.y[b] - table.y[a]
    const dz = table.z[b] - table.z[a]
    return dy / (Math.hypot(dx, dy, dz) || 1)
  }
}

/** From a standing start at 60 fps; Infinity past `maxSeconds`. */
export function lapSeconds(curve: TrackCurve, speeds: RideSpeeds, maxSeconds = 600): number {
  if (speeds.plan) {
    const lap = planTimeAt(speeds.plan, speeds.plan.table.length)
    return lap <= maxSeconds ? lap : Infinity
  }
  const state: RideState = { progress: 0, velocity: 0, time: 0 }
  const tangentY = curveTangentY(curve)
  let travelled = 0
  for (let frame = 1; frame <= maxSeconds * 60; frame++) {
    const before = state.progress
    advanceRide(state, tangentY, speeds, 1)
    travelled += wrap01(state.progress - before)
    if (travelled >= 1) return frame / 60
  }
  return Infinity
}

/**
 * Arc distance ridden at each tenth of a second of level time over `seconds`, from the start at rest, if the ride kept
 * pace with the level timer. It may fall behind: slow-mo (FRENZY) slows the ride and not the timer, and today's rule
 * caps a hitch at `MAX_RIDE_STEP_FRAMES`. Spawning leaves slack for that (`RIDE_PACE_SLACK`).
 */
export function rideProfile(table: ArcTable, speeds: RideSpeeds, seconds: number): Float64Array {
  const framesPerSample = 60 / PROFILE_RATE
  const profile = new Float64Array(Math.ceil(seconds * PROFILE_RATE) + 1)
  if (speeds.plan) {
    for (let k = 1; k < profile.length; k++) profile[k] = planDistance(speeds.plan, k / PROFILE_RATE)
    return profile
  }
  const tangentY = tableTangentY(table)
  const state: RideState = { progress: 0, velocity: 0, time: 0 }
  let ridden = 0
  for (let k = 1; k < profile.length; k++) {
    for (let f = 0; f < framesPerSample; f++) {
      // The track parameter isn't arc length (`TrigCurve`): measure the arc it moves through.
      const from = distanceAtT(table, state.progress)
      advanceRide(state, tangentY, speeds, 1)
      const step = distanceAtT(table, state.progress) - from
      ridden += step < 0 ? step + table.length : step
    }
    profile[k] = ridden
  }
  return profile
}
