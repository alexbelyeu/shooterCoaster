/** Daily Run: one seeded run per UTC day, so every player shares it. */
import { hashString } from '@/utils/rng'
import type { ScoreEntry } from '@/types/game'
import { getAllLevels } from './LevelRegistry'

/**
 * The daily's rotations, oldest first: from `from` (a UTC day key) on, day by day through the registry's first `worlds`
 * levels in campaign order, starting at the first. Past days keep their level, so their boards and ghosts stay valid
 * (#2125): when a world ships, add an entry dated after its deploy instead of changing one, and the same one in
 * api/_lib/daily.ts. The first entry is the original levels 1–3 rotation by day number since the epoch.
 */
export const DAILY_ROTATIONS: readonly { from: string; worlds: number }[] = [
  { from: '1970-01-01', worlds: 3 },
  { from: '2027-01-01', worlds: 10 },
]

/** Daily bests older than this many days are dropped on save. */
export const DAILY_KEEP_DAYS = 30

export const DAY_MS = 86_400_000

/** Consecutive UTC days with a finished daily run; `lastKey` is the most recent one. */
export interface DailyStreak {
  count: number
  lastKey: string | null
}

/** The week's stamp card (#2625), a week running Monday to Sunday, UTC. */
export interface StampCard {
  /** The days stamped in the week last ridden. */
  days: readonly string[]
  /** Most stamps in any one week: what the card has won for good. */
  best: number
}

/** Days in a stamp card's week. */
export const FULL_CARD = 7

export const EMPTY_CARD: StampCard = { days: [], best: 0 }

/** Storage key of a date's UTC day: `YYYY-MM-DD`. */
export function dailyKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Milliseconds from `now` (epoch ms) to the next UTC midnight, when the daily changes. */
export function msUntilNextUtcDay(now: number): number {
  return DAY_MS - (now % DAY_MS)
}

const keyOf = (date: Date | string): string => (typeof date === 'string' ? date : dailyKey(date))

export function dayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS)
}

export function dailySeed(date: Date | string): number {
  return hashString(`daily-${keyOf(date)}`)
}

/** The day's level: any world, campaign-locked or not, and never one that repeats within its rotation's length. */
export function dailyLevel(date: Date | string): string {
  const day = dayNumber(keyOf(date))
  let rotation = DAILY_ROTATIONS[0]
  for (const r of DAILY_ROTATIONS) if (dayNumber(r.from) <= day) rotation = r
  return getAllLevels()[(day - dayNumber(rotation.from)) % rotation.worlds].id
}

/**
 * The streak after finishing a daily on `key`: same day keeps it, the next day extends it, a gap restarts it.
 * An earlier day (a run started before midnight UTC and finished after a later day's) leaves it as it is.
 */
export function extendStreak(streak: DailyStreak, key: string): DailyStreak {
  if (streak.lastKey === null) return { count: 1, lastKey: key }
  const gap = dayNumber(key) - dayNumber(streak.lastKey)
  if (gap <= 0) return streak
  return { count: gap === 1 ? streak.count + 1 : 1, lastKey: key }
}

/** The streak as of `todayKey`: still alive if the last daily was today or yesterday, else 0. */
export function currentStreak(streak: DailyStreak, todayKey: string): number {
  if (streak.lastKey === null) return 0
  const gap = dayNumber(todayKey) - dayNumber(streak.lastKey)
  return gap === 0 || gap === 1 ? streak.count : 0
}

/** The Monday-to-Sunday week a day number falls in (day 0 was a Thursday). */
export const weekNumber = (day: number): number => Math.floor((day + 3) / 7)

/** The card after finishing the daily of `key`: the same card if that day is stamped or the card already holds the next week (a clock that ran ahead). */
export function stampDay(card: StampCard, key: string): StampCard {
  const week = weekNumber(dayNumber(key))
  const held = card.days.length ? weekNumber(dayNumber(card.days[0])) : -Infinity
  if (week + 1 === held || card.days.includes(key)) return card
  const days = week === held ? [...card.days, key] : [key]
  return { days, best: Math.max(card.best, days.length) }
}

export function pruneDaily(saved: Record<string, ScoreEntry>, todayKey: string): Record<string, ScoreEntry> {
  const today = dayNumber(todayKey)
  const kept: Record<string, ScoreEntry> = {}
  for (const [key, entry] of Object.entries(saved)) {
    if (today - dayNumber(key) < DAILY_KEEP_DAYS) kept[key] = entry
  }
  return kept
}
