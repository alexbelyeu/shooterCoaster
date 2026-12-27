/** Antarctica's encore (#2695): how its mittens move. */
import { Euler } from 'three'
import type { PrizeMotion } from '../../shared/encore.hot'

const _e = new Euler(0, 0, 0, 'YXZ')

/** Hanging still, palm to the rider, and waving: fingers from side to side. */
export const WAVES: PrizeMotion = {
  lift: () => 0,
  turn: (i, age, yaw, out) => {
    out.setFromEuler(_e.set(0, yaw, 0.55 * Math.sin(age * 9 + i)))
  },
}
