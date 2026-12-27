/** Sky Harbour's encore (#2695): how its pinwheels move. */
import { yawRoll, type PrizeMotion } from '../../shared/encore.hot'

/** Face to the rider and whirling round their hubs, in gusts: quick and pushed up a little, then slowing and sinking, never backwards. */
export const WHIRLS: PrizeMotion = {
  lift: (i, age) => 2 * Math.sin(age * 5 + i),
  turn: (i, age, yaw, out) => {
    yawRoll(yaw, -6 * age - Math.sin(age * 5 + i), out)
  },
}
