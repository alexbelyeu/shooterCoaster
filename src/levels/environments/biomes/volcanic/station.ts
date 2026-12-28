import { Color } from 'three'
import type { StationDressing } from '@/track/stationGeometry'

const PLATE = '#6b6266'
const STEEL = '#b9b4bc'
const IRON = '#8a8288'
const WOOD = '#b0703c'
/** Over 1, so it glows in the platform's lamplight. */
const HOT = new Color(4, 1.1, 0.12)

/** A forge: an anvil on its block with a hot bar and a hammer on the left; a pan of coals and a chain on the right, on iron plates. */
export const station: StationDressing = [
  ['box', PLATE, [1.234, -0.05, -1.35], [0.7, 0.02, 4.5]],
  ['box', PLATE, [-1.234, -0.05, -1.35], [0.7, 0.02, 4.5]],
  ['tube', WOOD, [1.22, 0.08, 2.85], [0.22, 0.13, 0.2]],
  ['box', STEEL, [1.22, 0.28, 2.85], [0.1, 0.09, 0.1]],
  ['box', STEEL, [1.2, 0.42, 2.85], [0.2, 0.07, 0.13]],
  ['cone', STEEL, [1.52, 0.44, 2.85], [0.07, 0.14, 0.1], [0, 0, -1.57]],
  ['box', HOT, [1.18, 0.52, 2.8], [0.17, 0.03, 0.03], [0, 0.3, 0]],
  ['box', WOOD, [1.52, 0.17, 2.6], [0.025, 0.22, 0.025], [0, 0, 0.2]],
  ['box', STEEL, [1.56, 0, 2.6], [0.11, 0.06, 0.06]],
  ['tube', IRON, [-1.15, 0.12, 2.85], [0.34, 0.12, 0.22]],
  ['tube', HOT, [-1.15, 0.24, 2.85], [0.29, 0.02, 0.18]],
  ...[-0.98, -1.18, -1.34].map((x) => ['box', PLATE, [x, 0.26, 2.78], [0.06, 0.04, 0.06], [0.5, x * 9, 0.4]] as const),
  ...[0, 1, 2, 3, 4].map((i) => ['ring', STEEL, [-0.8 - i * 0.14, 0.02, 2.4], [0.1, 0.06, 0.06], [i % 2 ? 0.4 : 1.57, 0, 0]] as const),
]
