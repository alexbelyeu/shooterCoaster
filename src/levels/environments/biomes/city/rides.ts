import type { LevelRide } from '@/types/level'
import { CITY_LEVEL_RIDE } from './cityLevel'

/** The city world's rides by level (#871, #960): its chunk's `rides`, and what `shippedLevels.ts` finds for the tests. */
export const rides: Readonly<Record<string, LevelRide>> = {
  level7: { ...CITY_LEVEL_RIDE, goldenTarget: { at: 25.5, side: -20, up: 35, fast: { at: 26.5, side: -20, up: 35 } } },
}
