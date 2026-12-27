/** The gym's encore (#2695): how its carabiners move. */
import { yawRoll, type PrizeMotion } from '../../shared/encore.hot'

/** Hauled up 9 units as if on a rope, dropped faster and caught, about once a second, twisting on it but never edge-on to the rider. */
export const HAULED: PrizeMotion = {
  lift: (i, age) => {
    const at = (age + i * 0.37) % 1
    return 60 * at * at * (1 - at)
  },
  turn: (i, age, yaw, out) => {
    yawRoll(yaw + 0.7 * Math.sin(age * 4 + i), 0, out)
  },
}
