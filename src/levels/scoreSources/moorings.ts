import { SLIP_THE_MOORINGS } from '../scoring'
import type { LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

/** Slip the Moorings (#1399): its crates and bailing raiders, each a kill; their points are in `level.maxScore`. */
export const mooringKills = (level: LevelConfig) => (level.environment.moorings ? SLIP_THE_MOORINGS.crates + SLIP_THE_MOORINGS.raiders : 0)

export const moorings: ScoreSource = {
  maxKills: mooringKills,
  killPoints: (level) => (mooringKills(level) > 0 ? [SLIP_THE_MOORINGS.crateScore] : []),
}
