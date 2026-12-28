import { missPuff } from '@/effects/missPuff'
import type { Block } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'

const RED = '#e2382c'
const ORANGE = '#ff8a24'
const YELLOW = '#ffd04a'
const WHITE = '#f4f8ff'
const ICE = '#8fdcf4'
const STEEL = '#3c4668'

const arm = (y: number, x: number, color: string, z = 0): Block[] => [[24, 5, 2, color, x, y, z, 1], [5, 3, 2.2, WHITE, x * 2.1, y, z, 1]]
const icicle = (x: number, h: number): Block => [0.2, h, 0.2, ICE, x, -9 - h / 2, 4, 1, 5, 10]

/** The ice's: a weather balloon on its tether, a chairlift's last chair, a flag frozen stiff and a signpost to everywhere else. */
export const scenery: WorldScenery = {
  glow: true,
  // Not the steel or the ice: unlit, the chairlift's frame passed the rider as a flat navy slab (22 s, #2858).
  burning: [RED, ORANGE, YELLOW, WHITE],
  pieces: [
    {
      at: [220, 249, 328], yaw: -Math.PI / 2, r: 16, move: 'burst', sound: 'pop',
      puff: missPuff([RED], 'chunk', [ORANGE, WHITE], { size: 4 }),
      blocks: [
        [1, 240, 1, WHITE, 0, -134, 0], [8, 7, 8, YELLOW, 0, -20, 0],
        [4, 10, 4, RED, 0, -9, 0, 1, 10, 4], [16, 8, 16, ORANGE, 0, 0, 0, 1, 10, 1], [16, 9, 16, RED, 0, 8.5, 0, 1, 10, 0.5],
      ],
    },
    {
      at: [823, 142, -1190], yaw: -Math.PI / 2, r: 16, move: 'drop', pivot: [12, 14], sound: 'snap',
      puff: missPuff([ICE], 'chunk', [WHITE], { size: 3 }),
      blocks: [
        [4, 70, 4, STEEL, 24, -11, 0], [44, 3, 4, STEEL, 4, 24, 0], [46, 2, 5, WHITE, 4, 26, 0], [4.6, 12, 4.6, WHITE, 24, 6, 0], [1.6, 10, 1.6, STEEL, 12, 19, 0], [1.6, 10, 1.6, STEEL, -12, 19, 0],
        [2, 22, 2, YELLOW, 12, 3, 0, 1], [2, 22, 2, YELLOW, -12, 3, 0, 1], [28, 12, 2, RED, 0, 1, -3, 1], [28, 3, 11, ORANGE, 0, -7, 2, 1],
        icicle(-11, 8), icicle(-5, 13), icicle(1, 9), icicle(7, 14), icicle(12, 7),
      ],
    },
    {
      at: [1943, 95, -719], yaw: Math.PI, r: 16, move: 'swap', sound: 'shatter',
      puff: missPuff([ICE], 'chunk', [WHITE], { size: 5 }),
      blocks: [
        [2.4, 110, 2.4, YELLOW, 21, -37, 0],
        [32, 23, 7, ICE, 3, 4, 0, 1], [24, 6, 8, RED, 1, 9, 0, 1], [24, 5, 8, WHITE, 1, 3.5, 0, 1], [24, 5, 8, RED, 1, -1.5, 0, 1], icicle(-6, 9), icicle(3, 13), icicle(13, 7),
        ...[0, 1, 2].flatMap((i): Block[] => [[12, 7, 2, RED, i * 12 - 8, 12 + (i % 2) * 4, 0, 2], [12, 6, 2, WHITE, i * 12 - 8, 5.5 + (i % 2) * 4, 0, 2], [12, 7, 2, RED, i * 12 - 8, -1 + (i % 2) * 4, 0, 2]]),
      ],
    },
    {
      at: [1489, 100, -866], yaw: 0.2, r: 17, move: 'spin', sound: 'squeak',
      blocks: [
        ...[-34, -26, -18, -10, -2, 6, 14].map((y, i): Block => [2.6, 8, 2.6, i % 2 ? WHITE : RED, 0, y, 0, 0, 8, 1]), [5, 7, 5, YELLOW, 0, 21, 0, 0, 7, 0.6],
        ...arm(13, 11, ORANGE), ...arm(6, -11, YELLOW), ...arm(-1, 11, RED, 2), ...arm(-8, -11, ORANGE, 2),
      ],
    },
  ],
}
