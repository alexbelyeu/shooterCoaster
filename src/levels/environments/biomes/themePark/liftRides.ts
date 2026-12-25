/** The two rides the first climb passes (#2567, placed by `parkSpec.ts` `LIFT_RIDES`), their measures in world units from the ground. */

/** The great carousel's canopy, hollow so the rails climb out through it: its inner rim's height, its two rims' radii. */
export const CANOPY_Y = 131
export const CANOPY_HOLE = 52
export const CANOPY_RADIUS = 85
/** Its horses' circle, and how far under the rim they ride: as high as lets the car in below them. */
export const HORSE_RING = 66
export const HORSE_DROP = 13

/** The drop tower's column, its car's reach round it, and how high the car hangs before it falls and once it is braked. */
export const DROP_TOWER = { height: 310, car: 24, top: 285, bottom: 60 } as const
const DROP_AT = 8.5
const DROP_G = 440

/** The car's height at level second `t`. */
export function dropCarY(t: number): number {
  return Math.max(DROP_TOWER.bottom, DROP_TOWER.top - (DROP_G / 2) * Math.max(0, t - DROP_AT) ** 2)
}
