import { SCORE_VALUES, SNOWBALLED, thrownAllies } from '../scoring'
import type { ScoreSource } from './types'

/** A brute's thrown snowman shot in flight (#1609): one a brute; the snowman's kill is its wave's. */
export const snowballed: ScoreSource = {
  maxScore: (level) => thrownAllies(level.enemies) * SNOWBALLED.score,
  killPoints: (level) => (thrownAllies(level.enemies) > 0 ? [SCORE_VALUES.snowman + SNOWBALLED.score] : []),
}
