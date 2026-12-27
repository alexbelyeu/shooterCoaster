/** Antarctica's encore (#2695): how its mittens move. */
import type { PrizeMotion } from '../../shared/encore.hot'

/** Hanging still, palm to the rider, and waving: fingers from side to side. */
export const WAVES: PrizeMotion = {
  lift: () => 0,
  turn: (i, age, out) => {
    out.z = 0.55 * Math.sin(age * 9 + i)
  },
}
