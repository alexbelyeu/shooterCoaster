/** The most a run can score on each level, for the online leaderboard's server checks: generated into `api/_lib/levelLimits.ts`. */
import type { EnemyWave, LevelConfig } from '@/types/level'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import { getAllLevels } from './LevelRegistry'
import { SCORE_VALUES } from './scoring'
import * as sourceModules from './scoreSources'
import type { KillContext, ScoreSource } from './scoreSources/types'

export interface ScoreLimits {
  /** `level.maxScore` plus every source's bonus (`scoreSources/`), all at the top combo multiplier. */
  maxScore: number
  maxKills: number
  /** The most one kill can score at the top multiplier: the best enemy, or the boss's last weak point with its reward. */
  maxKillPoints: number
}

export const SCORE_SOURCES: readonly ScoreSource[] = Object.values(sourceModules)

export function scoreLimits(level: LevelConfig): ScoreLimits {
  const multiplier = COMBO_TIERS[TOP_TIER].multiplier
  const worth = (w: EnemyWave) => {
    for (const source of SCORE_SOURCES) {
      const value = source.killWorth?.(level, w)
      if (value !== undefined) return value
    }
    return SCORE_VALUES[w.type]
  }
  const ctx: KillContext = {
    worth,
    kill: (w) => SCORE_SOURCES.reduce((n, source) => n + (source.killBonus?.(level, w) ?? 0), worth(w)),
  }
  let bonus = 0
  let kills = 0
  let best = 0
  for (const source of SCORE_SOURCES) {
    bonus += source.maxScore?.(level) ?? 0
    kills += source.maxKills?.(level) ?? 0
    for (const points of source.killPoints?.(level, ctx) ?? []) best = Math.max(best, points)
  }
  return {
    maxScore: (level.maxScore + bonus) * multiplier,
    maxKills: kills,
    maxKillPoints: best * multiplier,
  }
}

export function campaignScoreLimits(): Record<string, ScoreLimits> {
  return Object.fromEntries(getAllLevels().map((level) => [level.id, scoreLimits(level)]))
}
