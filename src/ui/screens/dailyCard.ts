/** The Daily Run's ticket on the level select (pure). Apart from `levelSelectModel.ts`, which the store imports, so the house rules stay out of the startup JS (#2417). */
import { currentStreak, dailyKey, dailyLevel, type DailyStreak } from '@/levels/daily'
import { dailyRule } from '@/levels/dailyRules'
import type { ScoreEntry } from '@/types/game'
import type { BiomeType } from '@/types/level'
import type { LevelSelectSource } from './levelSelectModel'

export interface DailyCard {
  dateKey: string
  levelId: string
  levelName: string
  biome: BiomeType
  /** The day's house rule (#2417). */
  rule: string | null
  /** Today's best daily score, 0 when not played yet. */
  bestScore: number
  /** Consecutive days with a finished daily, 0 once a day is missed. */
  streak: number
}

/** The Daily Run card for `now`'s UTC day; never locked, whatever the campaign progress. */
export function buildDailyCard(
  now: Date,
  levels: readonly LevelSelectSource[],
  savedDaily: Record<string, ScoreEntry | undefined>,
  streak: DailyStreak,
): DailyCard {
  const dateKey = dailyKey(now)
  const levelId = dailyLevel(dateKey)
  const level = levels.find((l) => l.id === levelId)
  return {
    dateKey,
    levelId,
    levelName: level?.name ?? levelId,
    biome: level?.biome ?? 'themePark',
    rule: dailyRule(dateKey)?.line ?? null,
    bestScore: Math.max(0, savedDaily[dateKey]?.score ?? 0),
    streak: currentStreak(streak, dateKey),
  }
}
