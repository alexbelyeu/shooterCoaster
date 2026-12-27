import type { StationDressing } from '@/track/stationGeometry'

const SNOW = '#eef4fb'
const IRON = '#2b2f38'
const RED = '#d0342c'

/** A polar hut's doorstep: a lit stove with its kettle on the left, two pairs of skis stuck in a drift on the right, trodden snow underfoot. */
export const station: StationDressing = [
  ['box', SNOW, [1.234, -0.05, -1.35], [0.7, 0.03, 4.5]],
  ['box', SNOW, [-1.234, -0.05, -1.35], [0.7, 0.03, 4.5]],
  ['tube', IRON, [1.3, 0.22, 2.85], [0.26, 0.2, 0.22]],
  ['tube', IRON, [1.3, 0.44, 2.85], [0.31, 0.025, 0.27]],
  ['box', '#ff9a2e', [1.27, 0.22, 2.64], [0.12, 0.08, 0.02]],
  ['ball', '#2f7fc4', [1.3, 0.55, 2.85], [0.14, 0.1, 0.13]],
  ['ring', IRON, [1.3, 0.63, 2.85], [0.09, 0.09, 0.05]],
  ['ball', SNOW, [-1.15, -0.02, 2.8], [0.5, 0.16, 0.25]],
  ...[-0.9, -1.02, -1.28, -1.4].map((x, i) => ['box', i < 2 ? RED : '#ffd23f', [x, 0.36, 2.85], [0.04, 0.38, 0.015], [0, 0, i < 2 ? 0.12 : -0.12]] as const),
]
