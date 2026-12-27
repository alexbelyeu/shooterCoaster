import type { StationDressing } from '@/track/stationGeometry'

const SACK = '#d9bd86'

/** An airship's dock: a windsock on its mast on the left, mail sacks on the right. */
export const station: StationDressing = [
  ['tube', '#e8b84a', [1.45, 0.35, 2.8], [0.03, 0.4, 0.03]],
  ...[0, 1, 2, 3].map((i) => ['tube', i % 2 ? '#c8352e' : '#f4ead6', [1.35 - i * 0.14, 0.62, 2.8], [0.14 - i * 0.02, 0.07, 0.14 - i * 0.02], [0, 0, 1.57]] as const),
  ['ball', SACK, [-0.85, 0.14, 2.8], [0.2, 0.24, 0.18]],
  ['cone', SACK, [-0.85, 0.4, 2.8], [0.1, 0.09, 0.1], [3.14, 0, 0]],
  ['ball', SACK, [-1.3, 0.1, 2.75], [0.24, 0.19, 0.2]],
]
