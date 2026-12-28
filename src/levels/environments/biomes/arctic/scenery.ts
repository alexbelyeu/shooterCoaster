import { missPuff } from '@/effects/missPuff'
import type { Block, Part } from '../../shared/paintedParts'
import type { WorldScenery } from '../../shared/Scenery'

const RED = '#e2382c'
const ORANGE = '#ff8a24'
const YELLOW = '#ffd04a'
const WHITE = '#f4f8ff'
const ICE = '#8fdcf4'
const TIMBER = '#a8573f'

const arm = (y: number, x: number, color: string, z = 0): Block[] => [[24, 5, 2, color, x, y, z, 1], [5, 3, 2.2, WHITE, x * 2.1, y, z, 1]]
const icicle = (x: number, h: number, y = -9 - h / 2, z = 4, part: Part = 1): Block => [0.2, h, 0.2, ICE, x, y, z, part, 5, 10]
/** A whaler locked in the ice wall past the crest (#2905), drawn from the chairlift: the ride dives past too steeply for a piece of her own to be shot. */
const SHIP = -410
const WHALER: Block[] = [
  [84, 22, 24, TIMBER, -115, 2, SHIP], [28, 14, 24, TIMBER, -73, 9, SHIP, 0, 0, 0, [0, 0, 0.5]], [84, 4, 28, YELLOW, -115, 6, SHIP], [84, 4, 28, WHITE, -115, 14, SHIP],
  [80, 3, 3, TIMBER, -45, 20, SHIP],
  ...[-93, -133].flatMap((x): Block[] => [[3, 90, 3, TIMBER, x, 60, SHIP], [44, 5, 5, WHITE, x, 60, SHIP], [14, 8, 1, RED, x, 104, SHIP]]),
  ...[-59, -33, -23, -13].map((x, i) => icicle(x, 8 + (i % 2) * 4, 14, SHIP, 0)),
  [6, 8, 6, YELLOW, -43, 8, SHIP, 0, 6, 0.7], [7, 6, 7, RED, -43, 15, SHIP, 0, 4, 0.1],
]

/** The ice's: a weather balloon on its tether, a chairlift's last chair, a whaler locked in the ice, a flag frozen stiff and a signpost to everywhere else. */
export const scenery: WorldScenery = {
  glow: true,
  // Not the timber or the ice: unlit, a big block passes the rider as a flat slab (#2858).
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
      at: [880, 215, -1126], yaw: -Math.PI / 2, r: 16, move: 'drop', pivot: [12, 14], sound: 'snap',
      puff: missPuff([ICE], 'chunk', [WHITE], { size: 3 }),
      blocks: [
        // Its pylon stands on the far side of the chair: beside the rails it filled the frame (#2905).
        ...[-90, -60, -30, 0, 30, 60, 90].map((y, i): Block => [5, 30, 5, i % 2 ? WHITE : RED, 24, y, 0]), [28, 2, 2, YELLOW, 12, 16, 0], [1, 1, 300, TIMBER, 0, 14, 0],
        [2, 22, 2, YELLOW, 12, 3, 0, 1], [2, 22, 2, YELLOW, -12, 3, 0, 1], [28, 12, 2, RED, 0, 1, -3, 1], [28, 3, 11, ORANGE, 0, -7, 2, 1],
        [54, 5, 30, WHITE, 14, 104, -9], [44, 24, 24, RED, 14, 118, -9], [14, 14, 28, YELLOW, 14, 118, -9],
        [44, 14, 24, WHITE, 14, 137, -9, 0, 4, 0.1, [0, 0.8, 0]],
        ...[-13, -3, 7].map((x, i) => icicle(x, 8 + (i % 2) * 4)), ...WHALER,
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
