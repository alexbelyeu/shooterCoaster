import { pose } from '../../shared/paintedParts'
import type { StoneBlock } from './pyramidStone'

/**
 * The avenue of broken colossi the first lift climbs through (#2415): one stone king, his left forearm gone, drawn four
 * times. Level 2's crows burst out round their heads (`configs/level2.ts`).
 */

/** The king, facing -x, 400 from his ankles to the top of his crown; his legs run on 90 down into the sand. */
export const KING: readonly StoneBlock[] = [
  { pos: [-26, 30, -26], size: [44, 240, 40] },
  { pos: [12, 30, 26], size: [44, 240, 40] },
  { pos: [0, 210, 0], size: [66, 140, 104] },
  { pos: [0, 268, 0], size: [66, 34, 150] },
  { pos: [0, 205, -64], size: [36, 120, 26] },
  { pos: [0, 240, 64], size: [36, 50, 26] },
  // His face and its headcloth, nose, beard and crown.
  { pos: [-10, 325, 0], size: [60, 76, 56] },
  { pos: [12, 322, 0], size: [46, 84, 104] },
  { pos: [-42, 330, 0], size: [12, 24, 12] },
  { pos: [-42, 278, 0], size: [14, 40, 16] },
  { pos: [0, 385, 0], size: [44, 40, 44] },
]

/**
 * Where they stand, in the Pyramid's own frame (the ride climbs along +x to it): a pair knee-deep as a gate at the lift's
 * foot (4 s), one bowed over the rails so the car climbs under his chin (7 s), and the last with his face at the rider's
 * eye (9 s).
 */
export const COLOSSI = [
  pose([-1920, -100, -140]),
  pose([-1920, -100, 140]),
  pose([-1600, 30, -230], [0.7, Math.PI / 2, 0]),
  pose([-1230, 70, 90], [0, 0.25, 0]),
]
