import { BLIMP_PRIZE } from '../scoring'
import type { LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

const prizes = (level: LevelConfig) => (level.mechanics?.blimpPrizes ? BLIMP_PRIZE.count : 0)

/** The Golden Blimp's prize balloons (#2256), each a kill; their points are in `level.maxScore`. */
export const blimpPrizes: ScoreSource = {
  maxKills: prizes,
  killPoints: (level) => (prizes(level) > 0 ? [BLIMP_PRIZE.score] : []),
}
