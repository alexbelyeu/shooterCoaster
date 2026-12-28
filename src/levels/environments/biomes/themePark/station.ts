import type { StationDressing } from '@/track/stationGeometry'

const RED = '#d8262c'
const CREAM = '#fff1dc'
const GILT = '#f2b233'

/** The park gate: a popcorn cart on its wheels, heaped full, on the left; a striped ticket booth on the right. */
export const station: StationDressing = [
  ['box', RED, [1.2, 0.2, 2.9], [0.3, 0.12, 0.15]],
  ['box', GILT, [1.2, 0.34, 2.9], [0.33, 0.02, 0.18]],
  ...[0.97, 1.09, 1.2, 1.31, 1.43].map((x, i) => ['ball', '#ffe08a', [x, 0.38 + (i % 2) * 0.08, 2.9], [0.1, 0.09, 0.12]] as const),
  ...[1.03, 1.37].map((x) => ['ring', GILT, [x, 0.08, 2.73], [0.11, 0.11, 0.06]] as const),
  ['tube', (x) => (Math.abs(x) > 0.5 ? RED : CREAM), [-1.1, 0.2, 2.9], [0.26, 0.26, 0.2]],
  ['box', '#3a1420', [-1.1, 0.28, 2.7], [0.13, 0.1, 0.02]],
  ['cone', RED, [-1.1, 0.58, 2.9], [0.36, 0.13, 0.28]],
]
