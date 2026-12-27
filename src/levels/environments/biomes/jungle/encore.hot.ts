/** Jungle Ruins' encore (#2695): how its melon slices move. */
import { yawRoll, type PrizeMotion } from '../../shared/encore.hot'

/** Swinging as if from a liana: slow and wide from side to side, up at each end, face to the rider. */
export const SWINGS: PrizeMotion = {
  lift: (i, age) => -5 * Math.cos(age * 8 + 2 * i),
  turn: (i, age, yaw, out) => {
    yawRoll(yaw, Math.sin(age * 4 + i), out)
  },
}
