import { SHRINE_MASK } from '../scoring'
import type { LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

// Shut the falls' masks (#1416); `level.maxScore` counts their points.
const masks = (level: LevelConfig) => (level.mechanics?.sluice ? SHRINE_MASK.count : 0)

export const shrineMasks: ScoreSource = {
  maxKills: masks,
  killPoints: (level) => (masks(level) > 0 ? [SHRINE_MASK.score] : []),
}
