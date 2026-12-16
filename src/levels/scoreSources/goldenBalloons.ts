import { GOLDEN_BALLOON } from '../scoring'
import type { ScoreSource } from './types'

export const goldenBalloons: ScoreSource = {
  maxScore: (level) => (level.goldenBalloons ?? 0) * GOLDEN_BALLOON.score,
  maxKills: (level) => level.goldenBalloons ?? 0,
  killPoints: (level) => ((level.goldenBalloons ?? 0) > 0 ? [GOLDEN_BALLOON.score] : []),
}
