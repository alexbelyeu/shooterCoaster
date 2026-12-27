/** The Inferno's encore (#2695): how its dragon eggs move. */
import { Euler } from 'three'
import type { PrizeMotion } from '../../shared/encore.hot'

/** Radians a second, a hop every π, and how high, in units. */
const RATE = 3
const HEIGHT = 2.5
const _e = new Euler(0, 0, 0, 'YXZ')

/** Hopping as if something inside wants out, front to the rider, rocking over to the other side with each hop. */
export const HOPS: PrizeMotion = {
  lift: (i, age) => HEIGHT * Math.abs(Math.sin(age * RATE + i)),
  turn: (i, age, yaw, out) => {
    out.setFromEuler(_e.set(0, yaw, 0.25 * Math.sin(age * RATE + i)))
  },
}
