import type { LevelRide } from '@/types/level'
import { SKY_LEVEL_RIDE } from './skyLevel'

/** The sky world's rides by level (#1172): its chunk's `rides`, and what `shippedLevels.ts` finds for the tests. */
export const rides: Readonly<Record<string, LevelRide>> = {
  level9: { ...SKY_LEVEL_RIDE, goldenTarget: { at: 9.5, side: 110, up: 12 } },
}
