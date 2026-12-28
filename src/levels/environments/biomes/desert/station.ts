import type { StationDressing } from '@/track/stationGeometry'

const CLAY = '#c8743c'
const NILE = '#1f8f9c'
const RUG = '#a8323a'
const SAND = '#e8cf9a'

/** A caravan's camp: water jars on the left, rolled rugs on the right, and a long rug down each platform. */
export const station: StationDressing = [
  ...[1.2, -1.2].flatMap((x) => [
    ['box', SAND, [x, -0.05, -0.7], [0.45, 0.02, 3.4]] as const,
    ...[2.2, 1.2, 0.2].map((z) => ['box', RUG, [x, -0.04, z], [0.36, 0.02, 0.36]] as const),
  ]),
  ...([[1.12, 0.26, CLAY], [1.52, 0.18, NILE]] as const).flatMap(([x, r, color]) => [
    ['ball', color, [x, r - 0.04, 2.85], [r * 0.8, r, r * 0.8]] as const,
    ['tube', SAND, [x, r * 2, 2.85], [r * 0.4, r * 0.25, r * 0.4]] as const,
  ]),
  ...([[-0.95, 0.07, RUG], [-1.25, 0.07, NILE], [-1.1, 0.3, SAND]] as const).map(([x, y, color]) => ['tube', color, [x, y, 2.75], [0.14, 0.4, 0.14], [1.4, 0, 0]] as const),
]
