import { ENCORE_PRIZE } from '../scoring'
import type { LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

const prizes = (level: LevelConfig) => (level.mechanics?.encore ? ENCORE_PRIZE.count : 0)

/** The encore's prizes (#2686), each a kill; their points are in `level.maxScore`. */
export const encore: ScoreSource = {
  maxKills: prizes,
  killPoints: (level) => (prizes(level) > 0 ? [ENCORE_PRIZE.last] : []),
}
