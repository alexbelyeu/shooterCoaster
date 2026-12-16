import type { ScoreSource } from './types'

/** The waves' own enemies: their points are `level.maxScore`. */
export const waves: ScoreSource = {
  maxKills: (level) => level.enemies.reduce((n, w) => n + w.count, 0),
  killPoints: (level, { kill }) => level.enemies.map(kill),
}
