import type { CarLivery } from '@/track/carLivery'

const NAVY = '#2a4478'
const SNOW = '#eef4fb'
const HIDE = '#8a5a3c'
const HORN = '#d9b37a'

/** A sled in the navy of the Yeti's train (`TRAIN_CAR_GEO`): snow on its prow, curled runners and a carved reindeer. */
export const car: CarLivery = [
  ['box', '#1d2a4a', [0, -2, -2.6], [1.8, 0.4, 3.4]],
  ['box', NAVY, [0, -1.75, -5], [1.6, 0.5, 1.3]],
  ['box', '#ffd23f', [1.62, -1.22, -5], [0.08, 0.08, 1.3]],
  ['ball', SNOW, [0, -1.4, -6], [1.75, 0.4, 0.5]],
  ['hoop', '#8fe0ff', [2.05, -2, -5.4], [1.3, 1.25, 1.6], [0, 1.57, 0]],
  ['tube', HIDE, [0, -1, -5.7], [0.2, 0.35, 0.24], [-0.3, 0, 0]],
  ['ball', HIDE, [0, -0.72, -5.85], [0.24, 0.22, 0.42]],
  ['tube', HORN, [0.36, -0.52, -5.6], [0.06, 0.34, 0.06], [0, 0, -0.85]],
  ['tube', HORN, [0.6, -0.35, -5.6], [0.05, 0.18, 0.05]],
  ['tube', HORN, [0.32, -0.38, -5.6], [0.05, 0.16, 0.05]],
]
