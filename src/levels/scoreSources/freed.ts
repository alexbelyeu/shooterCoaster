import { SCORE_VALUES, addedBy } from '../scoring'
import type { ScoreSource } from './types'

/** Enemies a wave sets loose or rebuilds (`addedBy`): their points are in `level.maxScore`. */
export const freed: ScoreSource = {
  maxKills: (level) => level.enemies.reduce((n, w) => addedBy(w).reduce((m, g) => m + g.count, n), 0),
  killPoints: (level) => level.enemies.flatMap((w) => addedBy(w).map((g) => SCORE_VALUES[g.type])),
}
