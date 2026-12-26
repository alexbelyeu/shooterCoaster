import { missPuff } from '@/effects/missPuff'
import type { WorldScenery } from '../../shared/Scenery'

const RED = '#c4382c'
const CREAM = '#e6dcc4'
const BRASS = '#d89c34'
const WOOD = '#7a5034'
const AMBER = '#c86c24'

/** The lagoon's: a buoy off the station, a periscope by the camelbacks, a message in a bottle past the sea arch, a lifeboat on its davits up the second lift. */
export const scenery: WorldScenery = {
  glow: true,
  pieces: [
    {
      at: [-200, 14, 392], yaw: -Math.PI / 2, r: 15, move: 'tip', pivot: [0, -14], sound: (s, at) => s.kill(0, 'splash', at),
      puff: missPuff([CREAM], 'drop', ['#ffffff', '#9fdce4'], { up: 48 }),
      blocks: [
        [11, 9, 11, '#3f8f5a', 0, -16, 0, 1, 9, 1.2],
        [14, 7, 14, RED, 0, -9, 0, 1, 9, 1],
        [9, 9, 9, CREAM, 0, -1, 0, 1, 9, 0.8],
        [7.2, 9, 7.2, RED, 0, 8, 0, 1, 9, 0.6],
        [4, 6, 4, BRASS, 0, 15, 0, 1, 6, 0.7],
      ],
    },
    {
      at: [-240, 36, -438], yaw: Math.PI / 2, r: 15, move: 'spin', pivot: [0, 0], sound: (s, at) => s.kill(0, 'squeak', at),
      blocks: [
        [4, 48, 4, CREAM, 0, -20, 0, 0, 8, 1], [5, 4, 5, RED, 0, -5, 0, 0, 8, 1], [5, 4, 5, RED, 0, -17, 0, 0, 8, 1],
        [13, 12, 20, CREAM, 0, 7, 3, 1], [16, 15, 4, RED, 0, 7, 13, 1], [10, 9, 1, '#d8fbff', 0, 7, 15.5, 1],
        [28, 3, 3, RED, 0, 3, -3, 1],
      ],
    },
    {
      at: [-564, 13, 45], yaw: Math.PI, r: 14, move: 'burst', pivot: [0, 0], sound: (s, at) => s.kill(0, 'shatter', at),
      puff: missPuff([CREAM], 'chunk', [AMBER, BRASS], { size: 3 }),
      blocks: [
        [9, 20, 9, AMBER, 0, -4, 0, 1, 9, 1], [9, 6, 9, AMBER, 0, 9, 0, 1, 9, 0.35], [3.2, 9, 3.2, AMBER, 0, 16, 0, 1, 9, 1], [2.8, 4, 2.8, WOOD, 0, 22, 0, 1, 7, 1.2],
        [13, 10, 1, CREAM, 0, -4, 9, 1],
        [4, 24, 4, CREAM, 0, 1, 0, 2, 8, 1], [4.6, 4, 4.6, RED, 0, 1, 0, 2, 8, 1],
      ],
    },
    {
      at: [-215, 90, 108], yaw: -Math.PI / 2, r: 17, move: 'drop', pivot: [15, 8], sound: (s, at) => s.kill(0, 'snap', at),
      blocks: [
        [2.4, 118, 2.4, WOOD, -22, -39, 0], [2.4, 118, 2.4, WOOD, 22, -39, 0], [46, 2.4, 2.4, WOOD, 0, 20, 0],
        [1, 12, 1, CREAM, 15, 14, 0], [1, 12, 1, CREAM, -15, 6, 0, 1],
        [36, 3, 15, CREAM, 0, 2, 0, 1], [32, 6, 12, RED, 0, -2, 0, 1], [24, 4, 8, RED, 0, -6, 0, 1],
      ],
    },
  ],
}
