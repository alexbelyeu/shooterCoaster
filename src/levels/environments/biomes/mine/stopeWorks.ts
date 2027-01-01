import { FLOOR_Y, STOPE, hallFloor } from './config'
import { beam } from './mineFloor'
import type { Beam, Crystal } from './mineLayout'

// What stands in the old stope under the drift's trestle (#3179), pure: with the pit's lit walls (`floorMaterial`) it tells
// the rider how far down it goes.

type V3 = [number, number, number]

/**
 * The miners' scaffolds down the pit's far corners: their middles (x, z) either side of the rails, a landing every `drop`
 * from `top` under the floor to the pit's bottom, `half` wide, a lantern on each, so the lights shrink away downwards.
 */
export const SCAFFOLDS = { at: [[-1162, -636], [-1000, -630]], half: 15, top: 22, drop: 62, landings: 4 } as const
/** Crystals grown up from the bottom: place (x, z), height, violet or cyan. */
const GROWN = [[-1150, -560, 78, false], [-1138, -575, 48, true], [-1055, -585, 86, true], [-1042, -568, 52, false], [-1160, -440, 70, true], [-1035, -450, 64, false]] as const

/** Adds the scaffolds and the crystals. */
export function stopeWorks({ beams, lanterns, crystals }: { beams: Beam[]; lanterns: V3[]; crystals: Crystal[] }): void {
  const at = SCAFFOLDS.at
  const half = SCAFFOLDS.half
  const top = SCAFFOLDS.top
  const drop = SCAFFOLDS.drop
  const landings = SCAFFOLDS.landings
  at.forEach(([x, z], side) => {
    const foot = hallFloor(x, z)
    for (const s of [-half, half]) beam(beams, [x + s, foot, z], [x + s, FLOOR_Y + 6, z], 4)
    for (let k = 0; k < landings; k++) {
      const y = FLOOR_Y - top - k * drop
      const s = (k + side) % 2 ? half : -half
      beam(beams, [x - half - 6, y, z], [x + half + 6, y, z], 4)
      beam(beams, [x - s, y - drop, z], [x + s, y, z], 3)
      lanterns.push([x + s, y + 10, z + 8])
    }
  })
  for (const [x, z, height, violet] of GROWN) {
    const lean = (x - STOPE.x) / STOPE.rx
    const l = Math.hypot(lean, 1)
    crystals.push({ at: [x, hallFloor(x, z) - 4, z], dir: [lean / l, 1 / l, 0], height, radius: height * 0.16, violet })
  }
}
