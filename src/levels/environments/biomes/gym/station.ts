import type { StationDressing } from '@/track/stationGeometry'

const CHALK = '#f2f0e8'
const MAT = '#3a4452'
const BIRCH = '#d8b27a'
const BLUE = '#2f62c9'
const PINK = '#e0457b'
const LIME = '#a6d63a'

/** The front desk: rental shoes on its birch top on the left; two chalk buckets and a coiled rope on the right, on rubber mats. */
export const station: StationDressing = [
  ['box', MAT, [1.234, -0.05, -1.35], [0.7, 0.02, 4.51]],
  ['box', MAT, [-1.234, -0.05, -1.35], [0.7, 0.02, 4.51]],
  ['box', CHALK, [1.2, 0.15, 2.95], [0.32, 0.2, 0.14]],
  ['box', BIRCH, [1.2, 0.37, 2.92], [0.36, 0.025, 0.2]],
  ...[0.97, 1.1, 1.3, 1.43].flatMap((x, i) => [
    ['ball', i < 2 ? PINK : LIME, [x, 0.44, 2.82], [0.05, 0.05, 0.12]] as const,
    ['box', i < 2 ? PINK : LIME, [x, 0.48, 2.92], [0.04, 0.08, 0.05]] as const,
  ]),
  ['tube', BLUE, [-0.8, 0.13, 2.85], [0.15, 0.17, 0.15]],
  ['ball', CHALK, [-0.8, 0.3, 2.85], [0.13, 0.05, 0.13]],
  ['tube', PINK, [-1.14, 0.1, 2.95], [0.13, 0.14, 0.13]],
  ['ball', CHALK, [-1.14, 0.24, 2.95], [0.11, 0.05, 0.11]],
  ['ring', LIME, [-1.05, 0.01, 2.4], [0.17, 0.17, 0.17], [1.57, 0, 0]],
  ['ring', LIME, [-1.05, 0.08, 2.4], [0.15, 0.15, 0.17], [1.57, 0, 0]],
]
