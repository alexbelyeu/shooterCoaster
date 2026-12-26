import { missPuff } from '@/effects/missPuff'
import type { Block, WorldScenery } from '../../shared/Scenery'

const RED = '#c8352e'
const CREAM = '#f4f0e8'
const GOLD = '#f2c040'

const duck = (x: number): Block[] => [
  [10, 7, 5, '#ffd040', x, -4, 3, 1],
  [5, 5, 4, '#ffd040', x + 3, 1.5, 3, 1],
  [4, 1.6, 3, '#ff7a20', x + 7, 1, 3, 1],
]
/** The bunting hangs on the poles' faces, so its flags swing past them. */
const BUNTING_Z = 1.75
const flag = (x: number, color: string): Block => [1.2, 9, 0.4, color, x, 3, BUNTING_Z, 1, 4, 5]
const lantern = (x: number, z: number, color: string): Block => [5, 7, 5, color, x, -3, z, 1]

/** The midway's: a bell on the climb, bunting across from it, a shooting stall's ducks and a whirligig by the station straight. */
export const scenery: WorldScenery = {
  pieces: [
    {
      at: [-79, 50, 118], yaw: -Math.PI / 2, r: 14, move: 'ring', pivot: [0, 11], sound: (s, at) => s.bell(at),
      blocks: [
        [2.4, 66, 2.4, CREAM, 12, -20, 0],
        [18, 2.4, 2.4, RED, 5, 12, 0],
        [8, 12, 8, GOLD, 0, 4, 0, 1, 10, 0.45],
        [9.5, 2, 9.5, GOLD, 0, -2, 0, 1, 10, 0.9],
        [2, 4, 2, RED, 0, -4, 0, 1],
      ],
    },
    {
      at: [-39, 58, 182], yaw: -Math.PI / 2, r: 17, move: 'drop', pivot: [16, 9], sound: (s, at) => s.kill(0, 'flutter', at),
      blocks: [
        [2, 76, 2, CREAM, -17, -26, 0],
        [2, 76, 2, CREAM, 17, -26, 0],
        [32, 3, 1.5, RED, 0, 9, BUNTING_Z, 1],
        flag(-12, GOLD), flag(-4, '#3a8fd0'), flag(4, GOLD), flag(12, '#3a8fd0'),
      ],
    },
    {
      at: [-685, 44, 239], yaw: Math.PI, r: 16, move: 'tip', pivot: [0, -8], sound: (s, at) => s.kill(0, 'squeak', at),
      puff: missPuff(['#fff2c0'], 'feather', ['#ffd040']),
      blocks: [[46, 24, 12, RED, 0, -20, 0], [46, 4, 13, CREAM, 0, -12, 0], [46, 24, 1, '#2f6db5', 0, 2, -5], ...duck(-14), ...duck(0), ...duck(14)],
    },
    {
      at: [-386, 50, 218], yaw: Math.PI / 2, r: 17, move: 'spin', pivot: [0, 0], sound: (s, at) => s.kill(0, 'flutter', at),
      blocks: [
        [2.4, 58, 2.4, CREAM, 0, -27, 0],
        [9, 8, 9, RED, 0, 6, 0, 1, 8, 0.1],
        [32, 1.5, 1.5, GOLD, 0, 1, 0, 1],
        [1.5, 1.5, 32, GOLD, 0, 1, 0, 1],
        lantern(-15, 0, RED), lantern(15, 0, '#3a8fd0'), lantern(0, -15, '#8a3fc0'), lantern(0, 15, GOLD),
      ],
    },
  ],
}
