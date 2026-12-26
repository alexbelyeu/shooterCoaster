import type { CarLivery } from '@/track/carLivery'

const RED = '#d8262c'
const CREAM = '#fff1dc'
const GILT = '#f2b233'

/** A painted fairground car: a red bonnet with a cream stripe, a gilt rail and a carousel horse's head. */
export const car: CarLivery = [
  ['box', '#3a1420', [0, -2, -2.6], [1.9, 0.4, 3.4]],
  ['ball', RED, [0, -1.9, -5.3], [2.3, 0.95, 1.8]],
  ['ball', CREAM, [0, -1.88, -5.3], [0.7, 0.97, 1.83]],
  ['hoop', GILT, [0, -1.9, -5.4], [2.38, 1.02, 1.8]],
  ['ball', GILT, [1.6, -1.15, -5.6], [0.26, 0.26, 0.26]],
  ['tube', CREAM, [0, -0.95, -5.6], [0.24, 0.42, 0.34], [-0.25, 0, 0]],
  ['ball', CREAM, [0, -0.66, -5.85], [0.25, 0.25, 0.5]],
  ['ball', RED, [0, -0.72, -5.4], [0.12, 0.44, 0.16], [-0.25, 0, 0]],
  ['cone', CREAM, [0.24, -0.38, -5.5], [0.11, 0.27, 0.11], [0, 0, -0.3]],
]
