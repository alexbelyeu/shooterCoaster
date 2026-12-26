import type { CarLivery } from '@/track/carLivery'

const GOLD = '#f0b429'
const NILE = '#1f8f9c'

/** A pharaoh's chariot: a bowed Nile-blue front with a limewashed stripe in a gold rim, and a rearing cobra. */
export const car: CarLivery = [
  ['tube', GOLD, [0, -1.35, -4.6], [1.6, 0.45, 1.5]],
  ['tube', NILE, [0, -1.33, -4.6], [1.45, 0.45, 1.35]],
  ['box', '#e8cf9a', [0, -1.31, -4.6], [0.35, 0.45, 1.25]],
  ['tube', GOLD, [0, -1, -5.7], [0.12, 0.45, 0.14]],
  ['ball', NILE, [0, -0.82, -5.7], [0.36, 0.36, 0.1]],
  ['ball', GOLD, [0, -0.85, -5.66], [0.25, 0.3, 0.12]],
  ['ball', GOLD, [0, -0.48, -5.8], [0.17, 0.14, 0.3]],
]
