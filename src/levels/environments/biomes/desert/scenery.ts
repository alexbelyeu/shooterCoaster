import { missPuff } from '@/effects/missPuff'
import type { Block } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'

const BONE = '#f0e2c4'
const CLAY = '#b8492e'
const TEAL = '#1f9c9a'
const CREAM = '#f2dfb4'
const GOLD = '#f0b030'
const WOOD = '#5a3420'

const jar = (x: number, y: number): Block[] => [
  [5.4, 7, 5.4, CLAY, x, y, 0, 1, 9, 1.5], [8.1, 3, 8.1, CREAM, x, y + 5, 0, 1, 9, 1],
  [8.1, 5, 8.1, TEAL, x, y + 9, 0, 1, 9, 0.5], [5, 2, 5, CLAY, x, y + 12, 0, 1, 9, 1],
]
const tube = (x: number, h: number, color: string): Block => [1.5, h, 1.5, color, x, 6 - h / 2, 0, 1, 6, 1]
const rib = (x: number): Block => [3, 14, 12, BONE, x, 1, 0, 1]

/** The desert's: a camel's bones by the station, a wind chime up the lift, a carpet at its crest, jars on a pillar of the lost city. */
export const scenery: WorldScenery = {
  glow: true,
  pieces: [
    {
      at: [210, 18, -132], yaw: -0.89, r: 19, move: 'swap', sound: 'crunch',
      blocks: [
        [38, 4, 4, BONE, 0, 8, 0, 1], rib(-12), rib(-4), rib(4), rib(12), [9, 7, 4, BONE, 0, 12, 0, 1],
        [3, 26, 3, BONE, -17, -5, 0, 1], [3, 26, 3, BONE, 17, -5, 0, 1], [4, 18, 4, BONE, 21, 15, 0, 1], [15, 8, 8, BONE, 26, 24, 0, 1], [3, 3, 9, WOOD, 25, 25, 0, 1],
        [44, 4, 6, BONE, 0, -16, 0, 2], [4, 4, 28, BONE, -11, -13, 0, 2], [4, 4, 28, BONE, 8, -13, 0, 2], [15, 9, 9, BONE, 5, -8, 0, 2], [3, 3, 10, WOOD, 8, -7, 0, 2],
      ],
    },
    {
      at: [720, 206, -612], yaw: -0.89, r: 16, move: 'ring', pivot: [0, 14], sound: (s) => s.starChime(0),
      blocks: [
        [3, 180, 3, WOOD, -20, -70, 0], [32, 3, 3, WOOD, -6, 19, 0], [1.2, 6, 1.2, CREAM, 0, 15, 0],
        [24, 3, 9, CLAY, 0, 10, 0, 1], tube(-9, 18, GOLD), tube(-4.5, 23, TEAL), tube(0, 27, GOLD), tube(4.5, 23, TEAL), tube(9, 18, GOLD),
      ],
    },
    {
      at: [1101, 452, -845], yaw: -0.89, r: 17, move: 'fly', sound: 'flutter',
      blocks: [
        [38, 1.6, 22, CLAY, 0, 0, 0, 1], [30, 2, 15, TEAL, 0, 0, 0, 1], [16, 2.4, 8, GOLD, 0, 0, 0, 1],
        [2, 5, 22, GOLD, -20, -1, 0, 1], [2, 5, 22, GOLD, 20, -1, 0, 1], [38, 4, 1.6, GOLD, 0, -1, 11, 1],
      ],
    },
    {
      at: [344, 118, 352], yaw: 1.35, r: 17, move: 'burst', sound: 'shatter',
      puff: missPuff([CLAY], 'chunk', [CREAM, TEAL], { size: 4 }),
      blocks: [[34, 5, 16, CREAM, 0, -16, 0], [24, 100, 12, CLAY, 0, -68, 0], ...jar(-9, -10), ...jar(9, -10), ...jar(0, 5)],
    },
  ],
}
