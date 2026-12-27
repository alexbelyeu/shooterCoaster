import type { StationDressing } from '@/track/stationGeometry'

const RED = '#d0342c'
const WHITE = '#f4ead6'
const PLANKS = ['#a87c50', '#946a42', '#b58a5e']
const NET = '#2f6f62'
const CORK = '#e8923a'
const ROPE = '#d9bd86'

/** A pier: planks, a lifebelt and a rope round a bollard on the left; a buoy and a heap of net with its corks on the right. */
export const station: StationDressing = [
  ...Array.from({ length: 36 }, (_, i) => ['box', PLANKS[(i >> 1) % 3], [i % 2 ? 1.234 : -1.234, -0.05, 2.9 - (i >> 1) * 0.5], [0.7, 0.02, 0.25]] as const),
  ['ring', (x, y) => (x * y > 0 ? RED : WHITE), [1.2, 0.32, 2.95], [0.28, 0.28, 0.28], [0.2, 0, 1.97]],
  ['tube', '#3a4048', [0.75, 0.1, 2.1], [0.07, 0.14, 0.07]],
  ['ring', ROPE, [0.75, 0.01, 2.1], [0.14, 0.14, 0.14], [1.57, 0, 0]],
  ['ball', RED, [-0.85, 0.14, 2.85], [0.2, 0.2, 0.2]],
  ['ring', WHITE, [-0.85, 0.14, 2.85], [0.17, 0.17, 0.17], [1.57, 0, 0]],
  ['cone', RED, [-0.85, 0.42, 2.85], [0.16, 0.2, 0.16]],
  ['ball', NET, [-1.32, 0.02, 2.75], [0.32, 0.24, 0.25]],
  ['ball', CORK, [-1.15, 0.16, 2.56], [0.06, 0.06, 0.06]],
  ['ball', CORK, [-1.36, 0.22, 2.58], [0.06, 0.06, 0.06]],
  ['ball', CORK, [-1.52, 0.1, 2.54], [0.06, 0.06, 0.06]],
]
