import { missPuff } from '@/effects/missPuff'
import type { Block } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'

const RED = '#c4382c'
const CREAM = '#e6dcc4'
const BRASS = '#d89c34'
const WOOD = '#7a5034'
const AMBER = '#c86c24'
const DARK = '#7c3a16'
const LENS = '#2c94ba'
const GLINT = '#d8fbff'
const SHINE = '#ffc46a'

/** A round block lying along z, its `top` end to the front. */
const barrel = (r: number, long: number, color: string, y: number, z: number, top = 1): Block => [r, long, r, color, 0, y, z, 1, 12, top, [Math.PI / 2, 0, 0]]

/** The lagoon's: a buoy off the station, a periscope by the camelbacks, a message in a bottle past the sea arch, a lifeboat on its davits up the second lift. */
export const scenery: WorldScenery = {
  glow: true,
  burning: [GLINT, SHINE],
  bounce: [0, 0.07, 0.1],
  pieces: [
    {
      at: [-200, 14, 392], yaw: -Math.PI / 2, r: 15, move: 'tip', pivot: [0, -14], sound: 'splash',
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
      at: [-240, 36, -438], yaw: Math.PI / 2, r: 15, move: 'spin', sound: 'squeak',
      blocks: [
        [4, 48, 4, CREAM, 0, -20, 0, 0, 8, 1], [5, 4, 5, RED, 0, -5, 0, 0, 8, 1], [5, 4, 5, RED, 0, -17, 0, 0, 8, 1],
        [6, 4, 6, BRASS, 0, 0, 0, 1, 10, 1], [7, 13, 7, CREAM, 0, 8, 0, 1, 10, 1], [7, 4, 7, RED, 0, 16, 0, 1, 10, 0.5],
        barrel(6.4, 13, RED, 8, 7, 1.25), barrel(9.4, 2.4, BRASS, 8, 14), barrel(7.6, 1, LENS, 8, 15), [2, 7, 0.6, GLINT, 2.5, 9.5, 15.6, 1, 0, 1, [0, 0, -0.6]],
        [1.2, 26, 1.2, BRASS, 0, 3, -3, 1, 6, 1, [0, 0, Math.PI / 2]], [2, 5, 2, WOOD, 13, 3, -3, 1, 8, 1, [0, 0, Math.PI / 2]], [2, 5, 2, WOOD, -13, 3, -3, 1, 8, 1, [0, 0, Math.PI / 2]],
      ],
    },
    {
      at: [-564, 13, 45], yaw: Math.PI, r: 14, move: 'burst', sound: 'shatter',
      puff: missPuff([CREAM], 'chunk', [AMBER, BRASS], { size: 3 }),
      blocks: [
        [8, 3, 8, DARK, 0, -13, 0, 1, 12, 1.12], [9, 17, 9, AMBER, 0, -3, 0, 1, 12, 1], [9, 4, 9, AMBER, 0, 7.5, 0, 1, 12, 0.75], [6.7, 4, 6.7, AMBER, 0, 11.5, 0, 1, 12, 0.48],
        [3.2, 7, 3.2, AMBER, 0, 17, 0, 1, 10, 0.9], [4, 2, 4, DARK, 0, 19.5, 0, 1, 10, 1], [2.6, 4, 2.6, WOOD, 0, 22, 0, 1, 8, 1.2],
        [9.4, 10, 9.4, CREAM, 0, -4, 0, 1, 12, 1], [9.6, 1.4, 9.6, RED, 0, 0, 0, 1, 12, 1], [9.6, 1.4, 9.6, RED, 0, -8, 0, 1, 12, 1],
        barrel(2.6, 1, RED, -4, 9.3), [1.2, 4, 0.8, SHINE, 4, 3, 8.4, 1, 0, 1, [0, 0.45, 0]], [1, 5, 0.8, SHINE, 1.2, 16, 3, 1],
        [4, 24, 4, CREAM, 0, 1, 0, 2, 8, 1], [4.6, 4, 4.6, RED, 0, 1, 0, 2, 8, 1],
      ],
    },
    {
      at: [-215, 90, 108], yaw: -Math.PI / 2, r: 17, move: 'drop', pivot: [15, 8], sound: 'snap',
      blocks: [
        [1.8, 118, 1.8, WOOD, -22, -39, 0, 0, 8, 0.7], [1.8, 118, 1.8, WOOD, 22, -39, 0, 0, 8, 0.7], [48, 2.4, 3, WOOD, 0, 20, 0],
        [1.6, 12, 1.6, WOOD, -18, 15.5, 0, 0, 0, 1, [0, 0, -0.8]], [1.6, 12, 1.6, WOOD, 18, 15.5, 0, 0, 0, 1, [0, 0, 0.8]],
        [1, 12, 1, CREAM, 15, 14, 0], [1, 12, 1, CREAM, -15, 6, 0, 1],
        [11, 5, 4, RED, 0, -6, 0, 1, 12, 1.35], [15, 3, 5.4, CREAM, 0, -2, 0, 1, 12, 1.13], [17, 2.4, 6.4, RED, 0, 0.6, 0, 1, 12, 1.06], [18.6, 1.4, 7.4, BRASS, 0, 2.4, 0, 1, 12, 1],
        [16.6, 0.6, 5.8, DARK, 0, 3, 0, 1, 12, 1], [3, 1, 11, CREAM, -7, 3.6, 0, 1], [3, 1, 11, CREAM, 5, 3.6, 0, 1], barrel(3.4, 1.4, CREAM, -2, 7), barrel(1.7, 1.6, RED, -2, 7.2),
      ],
    },
  ],
}
