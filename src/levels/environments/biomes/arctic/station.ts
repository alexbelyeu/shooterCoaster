import type { StationDressing } from '@/track/stationGeometry'

const SNOW = '#eef4fb'
const IRON = '#1d2a4a'
const RED = '#ff3326'

/** A polar hut's doorstep: a lit stove with its kettle on the left, two pairs of skis stuck in a drift on the right, trodden snow underfoot. */
export const station: StationDressing = [
  ...[1.234, -1.234].map((x) => ['box', SNOW, [x, -0.05, -1.35], [0.7, 0.03, 4.5]] as const),
  ['tube', IRON, [1.3, 0.22, 2.85], [0.26, 0.2, 0.22]],
  ['tube', IRON, [1.3, 0.44, 2.85], [0.3, 0.03, 0.26]],
  ['box', '#ffb01f', [1.3, 0.22, 2.64], [0.12, 0.08, 0.02]],
  ['ball', RED, [1.3, 0.55, 2.85], [0.14, 0.1, 0.14]],
  ['ring', IRON, [1.3, 0.63, 2.85], [0.1, 0.1, 0.05]],
  ['ball', SNOW, [-1.15, 0, 2.85], [0.5, 0.14, 0.25]],
  ...[-0.9, -1.02, -1.28, -1.4].map((x) => ['box', x > -1.1 ? RED : '#ffd23f', [x, 0.36, 2.85], [0.04, 0.38, 0.02], [0, 0, x > -1.1 ? 0.12 : -0.12]] as const),
]
