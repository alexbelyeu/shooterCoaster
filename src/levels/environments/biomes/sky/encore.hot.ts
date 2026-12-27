/** Sky Harbour's encore (#2695): how its pinwheels move. */
import { yawRoll, type PrizeMotion } from '../../shared/encore.hot'

/** Whirling round their hubs face to the rider, faster and slower as if in gusts but never backwards. */
export const WHIRLS: PrizeMotion = {
  lift: (i, age) => 2 * Math.sin(age * 5 + i),
  turn: (i, age, yaw, out) => {
    yawRoll(yaw, -6 * age - Math.sin(age * 5 + i), out)
  },
}
