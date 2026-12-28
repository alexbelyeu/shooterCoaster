import { missPuff } from '@/effects/missPuff'
import type { Block } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'

const GOLD = '#e8a52c'
const BRONZE = '#a8662a'
const IRON = '#8a7488'
const BONE = '#e6cba2'
const BASALT = '#6a5560'
const DARK = '#4a3642'
const LAVA = '#ff6a1a'
const HOT = '#ffd04a'

/** The idol's face, on its front (`z` 1) and its back (-1): the car goes by it, then turns round. */
const face = (z: number): Block[] => [
  ...[-1, 1].flatMap((x): Block[] => [
    [8, 3.5, 5, BASALT, 3.6 * x, 6, 7 * z, 1, 0, 1, [0, 0, 0.25 * x]], [3.4, 2.6, 2, HOT, 3.6 * x, 2.4, 6.3 * z, 1],
  ]),
  [2.6, 10, 4, BASALT, 0, 1, 7.6 * z, 1, 4, 0.4], [9, 3, 2, LAVA, 0, -6, 7 * z, 1], [12, 5, 6, BASALT, 0, -10, 6 * z, 1],
]
const bar = (x: number, z: number): Block => [0.7, 22, 0.7, IRON, x, 0, z, 1, 5, 1]
const fire = (part: 1 | 2, color: string, core: string): Block[] => [
  [5, 18, 5, color, 0, 13, 0, part, 6, 0], [3, 12, 3, color, -5, 10, 0, part, 5, 0, [0, 0, 0.2]], [3, 12, 3, color, 5, 9, 0, part, 5, 0, [0, 0, -0.2]],
  [3, 14, 7, core, 0, 11, 0, part, 6, 0],
]
/** One round of the gong: how far out, how thick. */
const round = (r: number, d: number, color: string): Block => [r, d, r, color, 0, 0, 0, 1, 24, 1, [Math.PI / 2, 0, 0]]

/** The mountain's: a gong and a caged skull up the lift, a two-faced idol and a brazier by the turntable's lake. */
export const scenery: WorldScenery = {
  glow: true,
  burning: [LAVA, HOT, '#ff8a1e', '#ffe05a', '#2ec8ff', '#d2fbff'],
  bounce: [0.2, 0.04, 0],
  pieces: [
    {
      at: [560, 170, -1536], yaw: -Math.PI / 2, r: 15, move: 'ring', pivot: [0, 15], sound: (s, at) => s.bell(at),
      blocks: [
        [2.5, 90, 2.5, BASALT, -17, -27, 0, 0, 6, 0.8], [2.5, 90, 2.5, BASALT, 17, -27, 0, 0, 6, 0.8], [44, 4, 5, DARK, 0, 18, 0],
        round(13, 2, BRONZE), round(11, 2.6, GOLD), round(7, 3.2, BRONZE), round(6, 3.8, GOLD), round(3, 6, BRONZE),
      ],
    },
    {
      at: [626, 208, -1462], yaw: -Math.PI / 2, r: 14, move: 'drop', pivot: [8, 12], sound: 'snap',
      blocks: [
        [2.5, 160, 2.5, BASALT, 17, -56, 0, 0, 6, 0.8], [28, 3, 3, DARK, 5, 23, 0], [1.2, 12, 1.2, IRON, 8, 17, 0],
        [12, 4, 12, IRON, 0, 12, 0, 1, 8, 0.4], [12, 2, 12, IRON, 0, -11, 0, 1, 8, 1],
        ...[-10, 0, 10].flatMap((x) => [bar(x, x ? 4 : 11), bar(x, x ? -4 : -11)]),
        [7, 9, 7, BONE, 0, -1, 0, 1, 8, 0.6], [7, 5, 7, BONE, 0, -7, 2, 1], [3, 3, 3, DARK, -3, -2, 5, 1], [3, 3, 3, DARK, 3, -2, 5, 1],
      ],
    },
    {
      at: [-1240, 47, -165], yaw: 0, r: 16, move: 'tip', pivot: [0, -14], sound: 'crunch',
      puff: missPuff(['#a8988c'], 'drop', ['#ffd27a', '#ff7a2a'], { up: 44, glow: 1.2 }),
      blocks: [
        [15, 9, 14, DARK, 0, -17, 0, 0, 7, 0.75], [9.5, 23, 8.5, BASALT, 0, -1, 0, 1, 8, 0.85],
        [10, 4, 9, DARK, 0, 12, 0, 1, 8, 0.7], [5, 2, 5, LAVA, 0, 14, 0, 1, 6, 0.6], ...face(1), ...face(-1),
      ],
    },
    {
      at: [-1160, 56, -285], yaw: 0, r: 15, move: 'swap', sound: 'hiss',
      blocks: [
        [10, 9, 10, DARK, 0, -24, 0, 0, 7, 0.6], [3, 22, 3, BASALT, 0, -10, 0, 0, 6, 0.7], [4, 6, 4, BASALT, 0, 1, 0, 0, 10, 2.2],
        [10, 1.6, 10, BRONZE, 0, 4, 0, 0, 10, 1], [8, 1, 8, LAVA, 0, 5, 0, 0, 10, 0.9], ...fire(1, '#ff8a1e', '#ffe05a'), ...fire(2, '#2ec8ff', '#d2fbff'),
      ],
    },
  ],
}
