import type { StationDressing } from '@/track/stationGeometry'
import { BRIDGE_WOOD } from './jungleProps'

const KHAKI = '#c9b27c'
const CANVAS = '#6f7f45'
const STRAP = '#6b3f22'
const RED = '#d83a2c'

/** An expedition's camp: its map on a stand on the left, a red cross at the end of the trail; a rucksack, its bedroll and a pith helmet on the right. */
export const station: StationDressing = [
  ['box', BRIDGE_WOOD, [1.2, 0.2, 2.98], [0.025, 0.26, 0.025], [0, 0, -0.15]],
  ['box', BRIDGE_WOOD, [1.56, 0.2, 2.98], [0.025, 0.26, 0.025], [0, 0, 0.15]],
  ['box', '#f1dfae', [1.38, 0.46, 2.92], [0.29, 0.23, 0.01], [0.4, 0, 0]],
  ['box', '#5f9a4a', [1.53, 0.5, 2.92], [0.13, 0.17, 0.015], [0.4, 0, 0]],
  ['box', '#3f8fc0', [1.36, 0.46, 2.9], [0.025, 0.21, 0.01], [0.4, 0, 0.35]],
  ...[0.8, -0.8].map((roll) => ['box', RED, [1.2, 0.5, 2.9], [0.07, 0.016, 0.01], [0.4, 0, roll]] as const),
  ['box', CANVAS, [-0.95, 0.17, 2.85], [0.23, 0.22, 0.15]],
  ['box', '#56632f', [-0.95, 0.33, 2.83], [0.25, 0.09, 0.17]],
  ['box', '#56632f', [-0.95, 0.09, 2.7], [0.15, 0.08, 0.05]],
  ...[-0.85, -1.05].map((x) => ['box', STRAP, [x, 0.23, 2.66], [0.02, 0.17, 0.015]] as const),
  ['tube', RED, [-0.95, 0.51, 2.85], [0.09, 0.26, 0.09], [0, 0, 1.57]],
  ['ball', KHAKI, [-1.42, 0.01, 2.75], [0.24, 0.03, 0.3]],
  ['ball', KHAKI, [-1.42, 0.05, 2.75], [0.16, 0.17, 0.2]],
]
