import { missPuff } from '@/effects/missPuff'
import type { Block } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'
import { HALL } from './blockout'
import { GYM_SCALE } from './scale'

const RED = '#c93228'
const CREAM = '#e6dcc8'
const YELLOW = '#eab020'
const WOOD = '#c08a4c'
const DARK = '#4a2f1c'
const LIGHT = '#fff0c0'

/** A rope at `x` from `from` over a piece's spot at height `y` up to the roof. */
const rope = (y: number, x: number, from: number): Block => {
  const h = HALL.h * GYM_SCALE - y - from
  return [1.2, h, 1.2, CREAM, x, from + h / 2, 0]
}
/** A hold cut in the hangboard, over its lip. */
const slot = (x: number, y: number, w: number): Block[] => [[w, 3.6, 1, DARK, x, y, 2.6, 1], [w + 1, 1.2, 2, YELLOW, x, y - 2.2, 3, 1]]
/** One of the fan's blades, `turn` round its hub: an iron, the pitched blade and its painted tip. */
const blade = (turn: number): Block[] => ([[2, 1, 8, DARK, 7], [7.5, 1.2, 13, RED, 16], [7.5, 1.3, 4, YELLOW, 23]] as const).map(
  ([w, h, d, color, out]) => [w, h, d, color, Math.sin(turn) * out, -1, Math.cos(turn) * out, 1, 0, 1, [0, turn, 0.4]])

/** The hall's, all hung from the roof clear of the walls and their climbers: a hangboard and a chalk bucket over the Flame, a fan and a punchbag before Medusa. */
export const scenery: WorldScenery = {
  glow: true,
  burning: [LIGHT],
  bounce: [0.13, 0.03, 0.01],
  pieces: [
    {
      at: [154, 292, -140], yaw: 0, r: 14, move: 'burst', sound: 'chalk',
      puff: missPuff([CREAM], 'mote', ['#ffffff', YELLOW], { count: 14, size: 5 }),
      blocks: [
        rope(292, 0, 16), [1.2, 13, 1.2, CREAM, -8, 12, 0, 1], [1.2, 13, 1.2, CREAM, 8, 12, 0, 1], [18, 1.6, 1.6, RED, 0, 18, 0],
        [8, 18, 8, YELLOW, 0, -3, 0, 1, 9, 1.2], [8.6, 4, 8.6, RED, 0, -3, 0, 1, 9, 1.05], [8, 5, 8, CREAM, 0, 8, 0, 1, 7, 0.5],
      ],
    },
    {
      at: [84, 312, 212], yaw: 0, r: 21, move: 'drop', pivot: [20, 7], sound: 'snap',
      blocks: [
        rope(312, 20, 7), rope(312, -20, 14),
        [54, 21, 2, DARK, 0, 0, -3, 1], [48, 17, 5, WOOD, 0, 0, 0, 1], [48, 4, 6, WOOD, 0, 8.5, 0, 1, 0, 1, [0.5, 0, 0]],
        [3, 20, 7, RED, -25, 0, 0, 1], [3, 20, 7, RED, 25, 0, 0, 1], ...[[-15, 11], [0, 12], [15, 11]].flatMap(([x, w]) => slot(x, 2.5, w)), ...slot(-8, -4, 9), ...slot(8, -4, 9),
      ],
    },
    {
      at: [-323, 345, 146], yaw: Math.PI / 2, r: 17, move: 'spin', sound: 'flutter',
      blocks: [
        rope(345, 0, 5), [2.4, 5, 2.4, DARK, 0, 9, 0, 0, 8, 0.6], [6, 4, 6, RED, 0, 5, 0, 0, 10, 0.5], [6, 4, 6, RED, 0, 1, 0, 0, 10, 1],
        [6.4, 1.2, 6.4, YELLOW, 0, 1, 0, 0, 10, 1], [3, 2, 3, DARK, 0, -2, 0, 0, 10, 1.6], [2.6, 3, 2.6, LIGHT, 0, -4.5, 0, 0, 10, 1.4],
        ...[0, 1, 2, 3, 4].flatMap((i) => blade((i * Math.PI) / 2.5)),
      ],
    },
    {
      at: [-431, 340, 253], yaw: Math.PI / 2, r: 15, move: 'ring', pivot: [0, 27], sound: 'crunch',
      blocks: [
        rope(340, 0, 27), [1.6, 8, 1.6, CREAM, 0, 23, 0, 1],
        [8, 34, 8, RED, 0, 0, 0, 1, 9, 1], [8.4, 7, 8.4, CREAM, 0, 5, 0, 1, 9, 1], [8, 4, 8, DARK, 0, 19, 0, 1, 9, 0.4],
      ],
    },
  ],
}
