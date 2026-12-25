/** The Climber's pose on its route at a moment (`climbMotion.ts` has the route and the cycle's timings). */
import { CLIMB, type ClimbPhase, type ClimbPose, type ClimbRoute } from './climbMotion'
import { LOWER_SPEED, MOVE_SECONDS } from './climbRoute'

const ease = (x: number) => x * x * (3 - 2 * x)

/** Into `out`: no allocation per frame. */
export function climbPose(route: ClimbRoute, t: number, out: ClimbPose): ClimbPose {
  const moves = route.moveStart.length
  const last = route.v.length - 1
  if (moves === 0 || t >= route.duration) return setPose(out, route.u[last], route.v[last], 'topped', 0, 0, 0, 0, true)
  let k = 0
  while (k + 1 < moves && route.moveStart[k + 1] <= t) k++
  const tau = Math.max(0, t - route.moveStart[k])
  const lead = (k % 2) as 0 | 1
  const legSign = lead === 0 ? -1 : 1
  if (tau < CLIMB.reach) {
    return setPose(out, route.u[k], route.v[k], 'reach', lead, ease(tau / CLIMB.reach), CLIMB.bent, legSign, false)
  }
  if (tau < CLIMB.reach + CLIMB.pull) {
    const p = ease((tau - CLIMB.reach) / CLIMB.pull)
    const u = route.u[k] + (route.u[k + 1] - route.u[k]) * p
    const v = route.v[k] + (route.v[k + 1] - route.v[k]) * p
    return setPose(out, u, v, 'pull', lead, 1 - (1 - CLIMB.bent) * p, CLIMB.bent * (1 - p), legSign * (1 - 2 * p), false)
  }
  const after = tau - MOVE_SECONDS
  // The clip: the free hand (the next move's lead) goes up to the bolt and back.
  const clip = after >= 0 ? Math.sin(Math.PI * Math.min(1, after / CLIMB.clip)) : 0
  return setPose(out, route.u[k + 1], route.v[k + 1], after >= 0 ? 'clip' : 'rest', lead, CLIMB.bent, 0.55 * clip, -legSign, false)
}

/**
 * Lowering off (the fire alarm, #1392): from `fromV`, `seconds` ago, down the wall at `LOWER_SPEED`, both hands on the rope
 * and the feet on the wall; at its foot it has gone (escaped).
 */
export function lowerPose(u: number, fromV: number, seconds: number, out: ClimbPose): ClimbPose {
  const v = Math.max(0, fromV - LOWER_SPEED * seconds)
  return setPose(out, u, v, 'rest', 0, 0.6, 0.6, 0, v === 0)
}

function setPose(
  out: ClimbPose, u: number, v: number, phase: ClimbPhase, lead: 0 | 1, leadArm: number, trailArm: number, legs: number, escaped: boolean,
): ClimbPose {
  out.u = u
  out.v = v
  out.phase = phase
  out.lead = lead
  out.arms[lead] = leadArm
  out.arms[1 - lead] = trailArm
  out.legs = legs
  out.escaped = escaped
  return out
}
