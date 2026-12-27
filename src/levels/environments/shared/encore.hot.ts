/** The encore's prizes (#2686): when each flies out of the beaten boss and where it hangs in the rider's view. */
import { Euler, Object3D, Quaternion, Vector3 } from 'three'
import { ENCORE_PRIZE } from '@/levels/scoring'

/** Level seconds from the kill to the first prize: the boss's fall first. */
export const OPENS = 0.5
/** From the last prize shot, or the last call for those left, to the results. */
export const FLOURISH = 0.8
/** The last prize is out this long before the last call, whatever is left of the run. */
const LAST_HANGS = 1.4
/** A prize shot brings the next at once while fewer than this are up. */
export const MIN_UP = 4
export const FLIGHT = 0.5
/** An unshot prize drops out of the view after this long; the last one stays to the last call. */
export const HANGS = 2.2
export const DROPS = 0.6
/** Near enough that no dune, support or cave wall comes between. */
export const AHEAD = 110
/** Half the drawn size of a prize, its hit radius, and how much bigger the last one is. */
export const PRIZE_SIZE = 10.5
export const PRIZE_HIT_RADIUS = 18
export const LAST_SCALE = 1.7

/** Whether prize `i` leaves the boss, `since` s after the kill with `up` out, the encore's last call `lastCall` s after it. */
export function prizeDue(i: number, up: number, since: number, lastCall: number): boolean {
  if (i >= ENCORE_PRIZE.count || since < OPENS || since >= lastCall) return false
  return up < MIN_UP || since >= OPENS + (i * (lastCall - LAST_HANGS - OPENS)) / (ENCORE_PRIZE.count - 1)
}

/** Whether prize `i` has dropped out of the view, `age` s after it left. */
export function prizeGone(i: number, age: number): boolean {
  return i < ENCORE_PRIZE.count - 1 && age > HANGS + DROPS
}

/** The turn about y that faces a prize's +z back at a rider looking along `look`: how it hangs in reduced motion, which doesn't spin it. */
export function yawToRider(look: Vector3): number {
  return Math.atan2(-look.x, -look.z)
}

/** How a world's prizes move on their spots, `age` s out (#2695), each world its own way. Reduced motion has none of it. */
export interface PrizeMotion {
  /** Units prize `i` is over its spot, at most 15 either way: any more leaves the view. */
  lift: (i: number, age: number) => number
  /** Prize `i`'s turn, `yaw` the one that faces the rider (`yawToRider`). */
  turn: (i: number, age: number, yaw: number, out: Quaternion) => void
}

const _e = new Euler(0, 0, 0, 'YXZ')

/** Sets `out` to a turn of `yaw` round the upright, `roll` over to a side and `pitch` head over heels: the worlds' motions that rock, twist or toss a prize. */
export function yawRoll(yaw: number, roll: number, out: Quaternion, pitch = 0): void {
  out.setFromEuler(_e.set(pitch, yaw, roll))
}

/** Bobbing and spinning: levels 2, 3 and 10. */
export const FLOATS: PrizeMotion = {
  lift: (i, age) => 2 * Math.sin(age * 4 + i),
  turn: (i, age, _yaw, out) => {
    out.setFromAxisAngle(Object3D.DEFAULT_UP, age * 3 + i)
  },
}

const _right = new Vector3()

/**
 * Prize `i`'s place `age` s after it left `from`: thrown in an arc to its spot `AHEAD` of the rider's `eye` along `look`,
 * inside an upright phone's view, then moving there by its world's `motion`. `still` (reduced motion): it grows on its spot.
 */
export function encorePrizeAt(i: number, age: number, from: Vector3, eye: Vector3, look: Vector3, still: boolean, motion: PrizeMotion, out: Vector3): Vector3 {
  const last = i === ENCORE_PRIZE.count - 1
  // Five columns and three rows, stepped so no two of five in a row overlap.
  const side = last ? 0 : 18 * (((i * 2) % 5) - 2)
  const up = last ? 27 : 19 * (i % 3) - 6
  _right.set(-look.z, 0, look.x).normalize()
  out.copy(eye).addScaledVector(look, AHEAD).addScaledVector(_right, side)
  out.y += up
  if (still) return out
  out.y += motion.lift(i, age)
  if (!last && age > HANGS) out.y -= 520 * (age - HANGS) ** 2
  const left = Math.max(0, 1 - age / FLIGHT)
  out.lerp(from, left * left)
  out.y += 120 * left * (1 - left)
  return out
}
