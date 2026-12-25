/** A Climber's route up its wall and the pose it starts in; the climb cycle's timings are in `climbMotion.ts`. */
import { createRng } from '@/utils/rng'
import { CLIMB, type ClimbPose, type ClimbRoute } from './climbMotion'

/** World units per metre at the figurine's scale (it stands ~1.75 m, `CLIMBER_SCALE` × its model). */
export const METRE = 33

/** Lowering off at the fire alarm (#1392): world units a second down the wall, about an auto belay's 3.5 m/s. */
export const LOWER_SPEED = 3.5 * METRE

export const MOVE_SECONDS = CLIMB.reach + CLIMB.pull + CLIMB.rest

export const newClimbPose = (): ClimbPose => ({ u: 0, v: 0, phase: 'rest', lead: 0, arms: [0, CLIMB.bent], legs: 1, escaped: false })

export function climbRoute(start: { u: number; v: number }, wall: { width: number; height: number }, seed: number): ClimbRoute {
  const rng = createRng(seed)
  const top = Math.max(start.v, wall.height - CLIMB.topOut)
  const uMin = Math.min(CLIMB.margin, wall.width / 2)
  const uMax = Math.max(wall.width - CLIMB.margin, wall.width / 2)
  const clampU = (u: number) => Math.min(uMax, Math.max(uMin, u))
  const u = [clampU(start.u)]
  const v = [start.v]
  while (v[v.length - 1] < top) {
    const last = v.length - 1
    v.push(Math.min(top, v[last] + CLIMB.step * (0.85 + 0.3 * rng())))
    u.push(clampU(u[last] + (rng() * 2 - 1) * CLIMB.drift))
  }
  const moveStart: number[] = []
  let t = 0
  for (let k = 0; k < v.length - 1; k++) {
    moveStart.push(t)
    t += MOVE_SECONDS
    if ((k + 1) % CLIMB.clipEvery === 0 && k + 1 < v.length - 1) t += CLIMB.clip
  }
  return { u, v, moveStart, duration: t }
}
