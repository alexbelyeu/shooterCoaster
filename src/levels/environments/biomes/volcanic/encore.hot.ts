/** The Inferno's encore (#2695): how its dragon eggs move. */
import type { PrizeMotion } from '../../shared/encore.hot'

/** Radians a second, a hop every π, and how high, in units. */
const RATE = 3
const HEIGHT = 2.5

/** Hopping as if something inside wants out, front to the rider, rocking over to the other side with each hop. */
export const HOPS: PrizeMotion = {
  lift: (i, age) => HEIGHT * Math.abs(Math.sin(age * RATE + i)),
  turn: (i, age, out) => {
    out.z = 0.25 * Math.sin(age * RATE + i)
  },
}
