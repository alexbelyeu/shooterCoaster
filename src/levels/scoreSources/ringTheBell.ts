import { BELL_SHELL } from '../scoring'
import type { LevelConfig } from '@/types/level'
import type { ScoreSource } from './types'

/** Ring the Bell's shells (#1368, `biomes/themePark/ringTheBell.ts` re-exports it). Here, not there: a shared module importing
 * the world's would pull all of it out of the Theme Park's chunk into the shared JS (#1682). */
export const SHELL_COUNT = 8

// Ring the Bell's shells (#1368): the level's opt-in is the registry's own (`mechanics.highStriker`), so the bound reads it.
const shells = (level: LevelConfig) => (level.mechanics?.highStriker ? SHELL_COUNT : 0)

export const ringTheBell: ScoreSource = {
  maxScore: (level) => shells(level) * BELL_SHELL.score,
  maxKills: shells,
  killPoints: (level) => (shells(level) > 0 ? [BELL_SHELL.score] : []),
}
