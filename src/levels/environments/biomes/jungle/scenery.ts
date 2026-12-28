import { missPuff } from '@/effects/missPuff'
import type { Block } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'

const RED = '#d83a2c'
const GOLD = '#ffc62e'
const BLUE = '#2c8fd0'
const CREAM = '#f6e6c0'
const WOOD = '#6a3c20'

/** One painted face of the totem, on its front and its back. */
const head = (y: number, color: string, brow: string): Block[] => [
  [16, 13, 12, color, 0, y, 0, 1], [19, 3, 14, brow, 0, y + 5, 0, 1], [4, 4, 13, CREAM, -4, y + 1, 0, 1], [4, 4, 13, CREAM, 4, y + 1, 0, 1], [9, 2, 13, WOOD, 0, y - 4, 0, 1],
]
const banana = (x: number, y: number): Block => [1.4, 19, 1.4, GOLD, x, y, 0, 1, 5, 3]

/** The jungle's: a totem by the station, bananas on a vine, a snake in a temple basket and the temple's drum. */
export const scenery: WorldScenery = {
  glow: true,
  pieces: [
    {
      at: [-400, 24, 666], yaw: 1.19, r: 17, move: 'spin', sound: 'squeak',
      blocks: [[7, 40, 7, WOOD, 0, -20, 0], ...head(-10, BLUE, GOLD), ...head(4, RED, BLUE), ...head(18, GOLD, RED)],
    },
    {
      at: [-264, 276, -37], yaw: -0.47, r: 17, move: 'burst', sound: 'splash',
      puff: missPuff([GOLD], 'chunk', [CREAM], { size: 5 }),
      blocks: [[2, 90, 2, WOOD, 0, 58, 0], [4, 30, 4, WOOD, 0, 3, 0, 1], ...[-10, 0, 10].flatMap((x) => [banana(x, 7), banana(x * 0.8, -5)]), banana(0, -16)],
    },
    {
      at: [1020, 93, -1814], yaw: -1.92, r: 17, move: 'swap', sound: 'squeak',
      blocks: [
        [30, 80, 30, WOOD, 0, -61, 0], [11, 20, 11, CREAM, 0, -11, 0, 0, 8, 1.3], [13.5, 5, 13.5, BLUE, 0, -11, 0, 0, 8, 1.1], [16, 7, 16, RED, 0, 2, 0, 1, 8, 0.3],
        [6, 18, 6, RED, 0, 5, 0, 2], [13, 9, 16, RED, 0, 18, 4, 2], [3, 3, 17, CREAM, -4, 20, 4, 2], [3, 3, 17, CREAM, 4, 20, 4, 2], [2, 2, 12, BLUE, 0, 15, 14, 2],
      ],
    },
    {
      at: [1011, 129, 35], yaw: Math.PI / 2, r: 17, move: 'ring', pivot: [0, 16], sound: 'chalk',
      blocks: [
        [4, 50, 5, WOOD, 19, -4, 0], [4, 50, 5, WOOD, -19, -4, 0], [48, 4, 5, WOOD, 0, 21, 0],
        [22, 26, 16, RED, 0, 0, 0, 1], [28, 15, 16, RED, 0, 0, 0, 1], [18, 21, 18, CREAM, 0, 0, 0, 1], [23, 12, 18, CREAM, 0, 0, 0, 1], [8, 8, 19, BLUE, 0, 0, 0, 1], [28, 3, 17, GOLD, 0, 9, 0, 1], [28, 3, 17, GOLD, 0, -9, 0, 1],
      ],
    },
  ],
}
