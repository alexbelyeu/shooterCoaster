import { missPuff } from '@/effects/missPuff'
import type { Block, WorldScenery } from '../../shared/Scenery'
import { HALL } from './blockout'
import { GYM_SCALE } from './scale'

const RED = '#c93228'
const CREAM = '#e6dcc8'
const YELLOW = '#eab020'
const WOOD = '#c08a4c'
const DARK = '#4a2f1c'

/** A rope at `x` from `from` over a piece's spot at height `y` up to the roof. */
const rope = (y: number, x: number, from: number): Block => {
  const h = HALL.h * GYM_SCALE - y - from
  return [1.2, h, 1.2, CREAM, x, from + h / 2, 0]
}
const slot = (x: number, y: number, w: number): Block => [w, 3.6, 1, DARK, x, y, 2.6, 1]

/** The hall's, all hung from the roof clear of the walls and their climbers: a chalk bucket past the Flame, a hangboard by the dyno's landing, a fan and a punchbag before Medusa. */
export const scenery: WorldScenery = {
  glow: true,
  pieces: [
    {
      at: [154, 292, -140], yaw: 0, r: 14, move: 'burst', pivot: [0, 0], sound: (s, at) => s.kill(0, 'chalk', at),
      puff: missPuff([CREAM], 'mote', ['#ffffff', YELLOW], { count: 14, size: 5 }),
      blocks: [
        rope(292, 0, 16), [1.2, 13, 1.2, CREAM, -8, 12, 0, 1], [1.2, 13, 1.2, CREAM, 8, 12, 0, 1], [18, 1.6, 1.6, RED, 0, 18, 0],
        [8, 18, 8, YELLOW, 0, -3, 0, 1, 9, 1.2], [8.6, 4, 8.6, RED, 0, -3, 0, 1, 9, 1.05], [8, 5, 8, CREAM, 0, 8, 0, 1, 7, 0.5],
      ],
    },
    {
      at: [-1254, 958, 772], yaw: Math.PI / 2, r: 21, move: 'drop', pivot: [20, 7], sound: (s, at) => s.kill(0, 'snap', at),
      blocks: [
        rope(958, 20, 7), rope(958, -20, 14),
        [50, 18, 5, WOOD, 0, 0, 0, 1], [50, 3, 6, RED, 0, 9, 0, 1], slot(-15, 2, 11), slot(0, 2, 12), slot(15, 2, 11), slot(-8, -5, 9), slot(8, -5, 9),
      ],
    },
    {
      at: [-323, 345, 146], yaw: Math.PI / 2, r: 17, move: 'spin', pivot: [0, 0], sound: (s, at) => s.kill(0, 'flutter', at),
      blocks: [
        rope(345, 0, 5), [5, 9, 5, RED, 0, 2, 0, 0, 8, 0.6],
        [20, 3, 9, YELLOW, 14, -2, 0, 1], [20, 3, 9, YELLOW, -14, -2, 0, 1], [9, 3, 20, RED, 0, -2, 14, 1], [9, 3, 20, RED, 0, -2, -14, 1],
      ],
    },
    {
      at: [-431, 340, 253], yaw: Math.PI / 2, r: 15, move: 'ring', pivot: [0, 27], sound: (s, at) => s.kill(0, 'crunch', at),
      blocks: [
        rope(340, 0, 27), [1.6, 8, 1.6, CREAM, 0, 23, 0, 1],
        [8, 34, 8, RED, 0, 0, 0, 1, 9, 1], [8.4, 7, 8.4, CREAM, 0, 5, 0, 1, 9, 1], [8, 4, 8, DARK, 0, 19, 0, 1, 9, 0.4],
      ],
    },
  ],
}
