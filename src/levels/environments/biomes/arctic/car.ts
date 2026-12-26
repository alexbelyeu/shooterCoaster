import type { CarLivery } from '@/track/carLivery'

const NAVY = '#2a4478'
const SNOW = '#eef4fb'
const HIDE = '#8a5a3c'
const HORN = '#d9b37a'

/** A sled in the navy of the Yeti's train (`TRAIN_CAR_GEO`): snow on its prow, curled runners and a carved reindeer. */
export const car: CarLivery = [
  ['box', '#1d2a4a', [0, -2.2, -2.6], [1, 0.4, 3.4]],
  ['box', NAVY, [0, -1.95, -4.85], [1, 0.45, 1.1]],
  ['box', '#ffd23f', [1, -1.48, -5], [0.06, 0.07, 1.3]],
  ['ball', SNOW, [0, -1.76, -5.85], [1.1, 0.34, 0.4]],
  ['hoop', '#8fe0ff', [1.28, -2.2, -5.3], [1.3, 1.15, 1.2], [0, 1.57, 0]],
  ['tube', HIDE, [0, -1.25, -5.7], [0.16, 0.35, 0.2], [-0.3, 0, 0]],
  ['ball', HIDE, [0, -0.98, -5.85], [0.2, 0.2, 0.38]],
  ['tube', HORN, [0.24, -0.78, -5.6], [0.05, 0.22, 0.05], [0, 0, -0.85]],
  ['tube', HORN, [0.38, -0.6, -5.6], [0.045, 0.17, 0.045]],
  ['tube', HORN, [0.2, -0.62, -5.6], [0.045, 0.14, 0.045]],
]
