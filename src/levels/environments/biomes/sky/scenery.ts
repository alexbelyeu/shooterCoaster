import { missPuff } from '@/effects/missPuff'
import type { Block, WorldScenery } from '../../shared/Scenery'

const WOOD = '#8a5a34'
const RED = '#c8352e'
const CREAM = '#f6eedd'
const BRASS = '#f2c040'

/** A loose rock under a piece with no turf to stand on. */
const rock = (y: number): Block => [5, 26, 5, '#7a5a4a', 0, y, 0, 0, 6, 4]
const cloth = (x: number, color: string): Block => [9, 13, 0.6, color, x, 3, 0, 1]

/** The harbour's: its bell, a weathercock on the signal mast, a washing line on a loose rock and a net of cargo on a hoist. */
export const scenery: WorldScenery = {
  pieces: [
    {
      at: [189, 22, 369], yaw: 0.7, r: 14, move: 'ring', pivot: [0, 11], sound: (s) => s.starChime(0),
      blocks: [
        [2.4, 40, 2.4, WOOD, -12, -7, 0], [2.4, 40, 2.4, WOOD, 12, -7, 0], [30, 3, 4, RED, 0, 13, 0],
        [8, 12, 8, BRASS, 0, 4, 0, 1, 10, 0.45], [9.5, 2, 9.5, BRASS, 0, -2, 0, 1, 10, 0.9],
      ],
    },
    {
      at: [168, 100, 82], yaw: 0, r: 15, move: 'spin', pivot: [0, 0], sound: (s, at) => s.kill(0, 'squeak', at),
      blocks: [
        [2.4, 106, 2.4, WOOD, 0, -56, 0],
        [30, 1.6, 1.6, BRASS, 0, -3, 0, 1], [1, 8, 1, BRASS, 15, -3, 0, 1, 4, 5],
        [11, 8, 2, RED, 0, 3, 0, 1], [5, 9, 2, RED, 6, 8, 0, 1], [6, 13, 2, CREAM, -8, 7, 0, 1], [4, 2, 1.5, BRASS, 10, 9, 0, 1],
      ],
    },
    {
      at: [168, 255, -326], yaw: 0, r: 17, move: 'fly', pivot: [0, 0], sound: (s, at) => s.kill(0, 'flutter', at),
      blocks: [
        rock(-26), [2, 26, 2, WOOD, -18, 0, 0], [2, 26, 2, WOOD, 18, 0, 0], [36, 0.8, 0.8, CREAM, 0, 10, 0],
        cloth(-11, RED), cloth(0, CREAM), cloth(11, '#3a6fb0'),
      ],
    },
    {
      at: [34, 116, 928], yaw: -Math.PI / 2, r: 15, move: 'burst', pivot: [0, 8], sound: (s, at) => s.kill(0, 'crunch', at),
      puff: missPuff([CREAM], 'chunk', [WOOD, BRASS, RED], { count: 12, size: 5 }),
      blocks: [
        rock(-32), [3, 36, 3, WOOD, 14, -2, 0], [20, 3, 3, RED, 5, 15, 0],
        [9, 16, 9, WOOD, 0, 2, 0, 1, 7, 0.3], [11, 9, 11, BRASS, 0, -3, 0, 1], [13, 2, 13, CREAM, 0, -3, 0, 1],
      ],
    },
  ],
}
