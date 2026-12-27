import type { CarLivery } from '@/track/carLivery'

const BRASS = '#e8b84a'

/** A flying machine's nose: a blue engine cowl with a brass collar, and a two-bladed propeller on a red boss. */
export const car: CarLivery = [
  ['ball', '#3d6e8f', [0, -1.1, -5], [0.36, 0.42, 1.1], [0.4, 0, 0]],
  ['tube', BRASS, [0, -0.78, -5.75], [0.31, 0.06, 0.35], [0.4 - Math.PI / 2, 0, 0]],
  ['ball', BRASS, [0, -0.6, -6.05], [0.1, 0.65, 0.04], [0, 0, -1.1]],
  ['ball', '#c8352e', [0, -0.6, -6], [0.13, 0.13, 0.13]],
]
