import { WHALE_FLOAT, WHALE_FREED } from '../scoring'
import { FLOAT_COUNT } from '../environments/biomes/ocean/whaleRescue'
import type { LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

// Free the Whale's floats (#1380), the fourth with the rescue's bonus.
const floats = (level: LevelConfig) => (level.environment.whale?.rescue ? FLOAT_COUNT : 0)

export const whaleRescue: ScoreSource = {
  maxScore: (level) => (floats(level) > 0 ? floats(level) * WHALE_FLOAT.score + WHALE_FREED.score : 0),
  maxKills: floats,
  killPoints: (level) => (floats(level) > 0 ? [WHALE_FLOAT.score + WHALE_FREED.score] : []),
}
