import type { StationDressing } from '@/track/stationGeometry'

const CLAY = '#d08a3a'
const NILE = '#1f8f9c'
const RUG = '#a8323a'
const SAND = '#e8cf9a'

/** A caravan's camp: water jars on the left, rolled rugs on the right, and a rug down each platform. */
export const station: StationDressing = [
  ...[1.2, -1.2].map((x) => ['box', SAND, [x, -0.05, 1.2], [0.45, 0.02, 1.4]] as const),
  ...[1.2, -1.2].map((x) => ['box', RUG, [x, -0.04, 1.2], [0.36, 0.02, 1.3]] as const),
  ['ball', CLAY, [1.12, 0.22, 2.85], [0.2, 0.26, 0.2]],
  ['tube', SAND, [1.12, 0.52, 2.85], [0.1, 0.06, 0.1]],
  ['ball', NILE, [1.52, 0.14, 2.85], [0.14, 0.18, 0.14]],
  ['tube', SAND, [1.52, 0.36, 2.85], [0.07, 0.04, 0.07]],
  ['tube', RUG, [-0.95, 0.07, 2.75], [0.14, 0.4, 0.14], [1.4, 0, 0]],
  ['tube', NILE, [-1.25, 0.07, 2.75], [0.14, 0.4, 0.14], [1.4, 0, 0]],
  ['tube', SAND, [-1.1, 0.3, 2.75], [0.14, 0.4, 0.14], [1.4, 0, 0]],
]
