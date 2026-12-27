import type { CarLivery } from '@/track/carLivery'

const CHALK = '#f2f0e8'

/** Two crash pads strapped into a seat, and a mountain goat with curled horns. */
export const car: CarLivery = [
  ['box', '#2f62c9', [0, -1.7, -5.5], [1, 0.4, 0.5]],
  ['box', '#c8302a', [0, -1.17, -5.6], [1, 0.12, 0.4]],
  ['box', '#1b2130', [0.6, -1.55, -5.5], [0.1, 0.53, 0.54]],
  ['tube', CHALK, [0, -0.9, -5.6], [0.18, 0.25, 0.2], [-0.4, 0, 0]],
  ['ball', CHALK, [0, -0.6, -5.8], [0.21, 0.24, 0.35]],
  ['hoop', '#d99a3a', [0.34, -0.56, -5.7], [0.21, 0.27, 1.6], [0, 0, -0.25]],
]
