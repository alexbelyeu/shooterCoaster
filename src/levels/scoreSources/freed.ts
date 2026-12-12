import { SCORE_VALUES, freedBy } from '../scoring'
import type { ScoreSource } from './types'

/** Enemies a wave sets loose or rebuilds (`freedBy`): their points are in `level.maxScore`. */
export const freed: ScoreSource = {
  maxKills: (level) => level.enemies.reduce((n, w) => n + (freedBy(w)?.count ?? 0), 0),
  killPoints: (level) => level.enemies.flatMap((w) => {
    const loose = freedBy(w)
    return loose ? [SCORE_VALUES[loose.type]] : []
  }),
}
