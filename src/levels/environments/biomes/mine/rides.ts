import type { LevelRide } from '@/types/level'
import { MINE_LEVEL_RIDE } from './mineLevel'

/** The mine world's rides by level (#1184): its chunk's `rides`, and what `shippedLevels.ts` finds for the tests. */
export const rides: Readonly<Record<string, LevelRide>> = {
  level10: { ...MINE_LEVEL_RIDE, goldenTarget: { at: 19, side: 90, up: 30 }, singingGeode: true },
}
