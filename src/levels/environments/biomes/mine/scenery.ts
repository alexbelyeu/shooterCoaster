import { missPuff } from '@/effects/missPuff'
import type { Block } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'

const RED = '#e0283c'
const WHITE = '#f0f4ff'
const BLUE = '#5a8ce0'

/** The mine's, white, red and blue where its bats are orange and its lanterns green: a danger sign and an outhouse in the drift, a cuckoo clock and dynamite over the lake. */
export const scenery: WorldScenery = {
  glow: true,
  pieces: [
    {
      at: [-1000, 50, -840], yaw: 0, r: 15, move: 'drop', pivot: [13, 8], sound: 'snap',
      blocks: [
        [3, 60, 3, BLUE, 17, -12, 0], [3, 60, 3, BLUE, -17, -12, 0], [38, 3, 3, BLUE, 0, 18, 0],
        [30, 21, 2, RED, 0, 0, 0, 1], [26, 17, 3, WHITE, 0, 0, 0, 1], [4, 8, 4, RED, 0, 3, 0, 1], [4, 3, 4, RED, 0, -5, 0, 1],
      ],
    },
    {
      at: [-1125, 38, -1184], yaw: 0, r: 17, move: 'tip', pivot: [0, -18], sound: 'squeak',
      blocks: [[20, 34, 18, WHITE, 0, -1, 0, 1], [25, 4, 23, RED, 0, 17, 0, 1], [14, 27, 19, BLUE, 0, -3, 0, 1], [5, 6, 20, WHITE, 0, 5, 0, 1]],
    },
    {
      at: [-135, 34, -654], yaw: -2.62, r: 16, move: 'swap', sound: 'squeak',
      blocks: [
        [4, 90, 4, BLUE, 0, -55, 0], [24, 26, 10, BLUE, 0, -2, 0], [33, 4, 13, RED, 0, 12, 0], [17, 4, 13, RED, 0, 16, 0],
        [16, 16, 12, WHITE, 0, -5, 0], [2, 7, 13, BLUE, 0, -2, 0], [6, 2, 13, BLUE, 2, -5, 0],
        [8, 7, 12, WHITE, 0, 7, 0, 1], [9, 8, 22, WHITE, 0, 7, 6, 2], [4, 3, 6, RED, 0, 6, 19, 2],
      ],
    },
    {
      at: [252, 38, -60], yaw: -1.92, r: 14, move: 'burst', sound: 'crunch',
      puff: missPuff([WHITE], 'chunk', [RED, BLUE], { size: 5 }),
      blocks: [
        [4, 90, 4, BLUE, 0, -55, 0], [28, 8, 16, BLUE, 0, -14, 0],
        ...[-8, 0, 8].flatMap((x): Block[] => [[3.8, 20, 3.8, RED, x, 0, 0, 1, 7, 1], [4, 5, 4, WHITE, x, 0, 0, 1, 7, 1]]),
      ],
    },
  ],
}
