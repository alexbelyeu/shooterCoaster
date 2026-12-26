import { missPuff } from '@/effects/missPuff'
import type { Block, WorldScenery } from '../../shared/Scenery'

const GOLD = '#e8a52c'
const IRON = '#8a7488'
const BONE = '#e6cba2'
const STONE = '#96705c'
const DARK = '#3a2430'

/** The idol's face, on its front (`z` 1) and its back (-1): the car goes by it, then turns round. */
const face = (z: number): Block[] => [
  [18, 4, 3, STONE, 0, 9, 7 * z, 1], [5, 11, 4, STONE, 0, 1, 8 * z, 1],
  [4, 4, 1, GOLD, -5, 4, 7.5 * z, 1], [4, 4, 1, GOLD, 5, 4, 7.5 * z, 1], [10, 3, 1, DARK, 0, -8, 7.5 * z, 1],
]
const bar = (x: number, z: number): Block => [1.4, 22, 1.4, IRON, x, 0, z, 1]
const fire = (part: 1 | 2, color: string, core: string): Block[] => [
  [8, 20, 8, color, 0, 13, 0, part, 6, 0], [4.5, 13, 4.5, core, 0, 9, 5, part, 5, 0], [4.5, 13, 4.5, core, 0, 9, -5, part, 5, 0],
]

/** The mountain's: a gong and a caged skull up the lift, a two-faced idol and a brazier by the turntable's lake. */
export const scenery: WorldScenery = {
  glow: true,
  pieces: [
    {
      at: [560, 170, -1536], yaw: -Math.PI / 2, r: 15, move: 'ring', pivot: [0, 15], sound: (s, at) => s.bell(at),
      blocks: [
        [3, 90, 3, STONE, -17, -27, 0], [3, 90, 3, STONE, 17, -27, 0], [42, 4, 5, STONE, 0, 18, 0],
        [26, 13, 2, GOLD, 0, 0, 0, 1], [13, 26, 2, GOLD, 0, 0, 0, 1], [20, 20, 2.4, GOLD, 0, 0, 0, 1], [8, 8, 5, '#e2583a', 0, 0, 0, 1],
      ],
    },
    {
      at: [626, 208, -1462], yaw: -Math.PI / 2, r: 14, move: 'drop', pivot: [8, 12], sound: (s, at) => s.kill(0, 'snap', at),
      blocks: [
        [3, 150, 3, STONE, 17, -51, 0], [28, 3, 3, STONE, 5, 23, 0], [1.2, 12, 1.2, IRON, 8, 17, 0],
        [18, 2.5, 18, IRON, 0, 11, 0, 1], [18, 2.5, 18, IRON, 0, -11, 0, 1],
        ...[-8, 0, 8].flatMap((x) => [bar(x, 8), bar(x, -8)]), bar(-8, 0), bar(8, 0),
        [9, 8, 9, BONE, 0, -4, 0, 1], [6, 4, 7, BONE, 0, -8, 0, 1],
      ],
    },
    {
      at: [-1240, 54, -205], yaw: 0, r: 16, move: 'tip', pivot: [0, -16], sound: (s, at) => s.kill(0, 'crunch', at),
      puff: missPuff(['#a8988c'], 'drop', ['#ffd27a', '#ff7a2a'], { up: 44, glow: 1.2 }),
      blocks: [[24, 14, 20, DARK, 0, -23, 0], [18, 32, 13, STONE, 0, 0, 0, 1], [13, 5, 13, '#e2583a', 0, 18, 0, 1], ...face(1), ...face(-1)],
    },
    {
      at: [-1160, 56, -285], yaw: 0, r: 15, move: 'swap', pivot: [0, 0], sound: (s, at) => s.kill(0, 'hiss', at),
      blocks: [[3, 34, 3, STONE, 0, -20, 0, 0, 6, 1], [5, 8, 5, STONE, 0, -1, 0, 0, 8, 1.8], ...fire(1, '#ff8a1e', '#ffe05a'), ...fire(2, '#2ec8ff', '#d2fbff')],
    },
  ],
}
