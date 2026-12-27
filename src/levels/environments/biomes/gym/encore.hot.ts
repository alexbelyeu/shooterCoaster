/** The gym's encore (#2695): how its carabiners move. */
import { Euler } from 'three'
import type { PrizeMotion } from '../../shared/encore.hot'

const _e = new Euler(0, 0, 0, 'YXZ')

/** Hauled up 9 units as if on a rope, dropped faster and caught, about once a second, twisting on it but never edge-on to the rider. */
export const HAULED: PrizeMotion = {
  lift: (i, age) => {
    const at = (age + i * 0.37) % 1
    return 60 * at * at * (1 - at)
  },
  turn: (i, age, yaw, out) => {
    out.setFromEuler(_e.set(0, yaw + 0.7 * Math.sin(age * 4 + i), 0))
  },
}
