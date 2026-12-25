/** The Daily Run's ticket on the level select (pure). Apart from `levelSelectModel.ts`, which the store imports, so the house rules stay out of the startup JS (#2417). */
import { currentStreak, dailyKey, dailyLevel, type DailyStreak, type StampCard } from '@/levels/daily'
import { dailyRule } from '@/levels/dailyRules'
import { FULL_CARD, weekBoxes, type WeekBox } from '@/levels/weekCard'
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
  /** This week's stamp card (#2625), each box with the world of its day. */
  week: (WeekBox & { biome: BiomeType })[]
  /** A full week, once: the gold stamp stays. */
  gold: boolean
}

/** The Daily Run card for `now`'s UTC day; never locked, whatever the campaign progress. */
export function buildDailyCard(
  now: Date,
  levels: readonly LevelSelectSource[],
  savedDaily: Record<string, ScoreEntry | undefined>,
  streak: DailyStreak,
  stamps: StampCard,
): DailyCard {
  const dateKey = dailyKey(now)
  const levelId = dailyLevel(dateKey)
  const level = levels.find((l) => l.id === levelId)
  const biomeOf = (id: string) => levels.find((l) => l.id === id)?.biome ?? 'themePark'
  return {
    dateKey,
    levelId,
    levelName: level?.name ?? levelId,
    biome: biomeOf(levelId),
    rule: dailyRule(dateKey)?.line ?? null,
    bestScore: Math.max(0, savedDaily[dateKey]?.score ?? 0),
    streak: currentStreak(streak, dateKey),
    week: weekBoxes(stamps, dateKey).map((box) => ({ ...box, biome: biomeOf(dailyLevel(box.key)) })),
    gold: stamps.best >= FULL_CARD,
  }
}
