import { Color } from 'three'
import type { StationDressing } from '@/track/stationGeometry'

const IRON = '#59616b'
const PLANK = '#8a5a32'
const HELMET = '#f6efe0'
const FLAME = new Color(2.6, 1.4, 0.35)

/** A pithead: miners' lamps hung on their rack on the left; helmets and a pick on a powder crate on the right. */
export const station: StationDressing = [
  ...[0.9, 1.44].map((x) => ['box', PLANK, [x, 0.28, 2.95], [0.03, 0.34, 0.03]] as const),
  ['box', PLANK, [1.17, 0.6, 2.95], [0.33, 0.03, 0.04]],
  ...[1.02, 1.17, 1.32].flatMap((x) => [
    ['cone', IRON, [x, 0.5, 2.9], [0.075, 0.06, 0.075]] as const,
    ['tube', FLAME, [x, 0.38, 2.9], [0.05, 0.07, 0.05]] as const,
    ['tube', IRON, [x, 0.29, 2.9], [0.07, 0.025, 0.07]] as const,
  ]),
  ['box', PLANK, [-1.03, 0.1, 2.9], [0.36, 0.16, 0.18]],
  ...[-0.85, -1.22].flatMap((x) => [
    ['tube', HELMET, [x, 0.27, 2.86], [0.17, 0.015, 0.19]] as const,
    ['ball', HELMET, [x, 0.27, 2.88], [0.13, 0.14, 0.14]] as const,
    ['box', FLAME, [x, 0.33, 2.74], [0.035, 0.035, 0.02]] as const,
  ]),
  ['box', PLANK, [-1.48, 0.2, 2.75], [0.02, 0.28, 0.02], [0, 0, 0.25]],
  ['box', IRON, [-1.55, 0.46, 2.75], [0.17, 0.03, 0.03], [0, 0, 0.25]],
]
