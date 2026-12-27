/** The city's encore (#2695): how its doughnuts move. */
import { Euler } from 'three'
import type { PrizeMotion } from '../../shared/encore.hot'

const _e = new Euler(0, 0, 0, 'YXZ')

/** How far through its toss prize `i` is, 0 to 1, at 1 while it rests: one toss a second, so spread that the last lands facing the rider as he flies in. */
const toss = (i: number, age: number) => Math.min(1, ((age + i * 0.367) % 1) * 1.4)

/** Tossed like pancakes: up, head over heels, caught icing out and held there a moment. */
export const TOSSED: PrizeMotion = {
  lift: (i, age) => {
    const at = toss(i, age)
    return 48 * at * (1 - at) - 3
  },
  turn: (i, age, yaw, out) => {
    out.setFromEuler(_e.set(-6.283 * toss(i, age), yaw, 0))
  },
}
