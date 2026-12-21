/** The Daily Run's World board (#854): which day a daily score may be for, on the server's own clock. Mirrors src/levels/daily.ts (`daily.test.ts` holds them together). */

import { LEVEL_LIMITS } from './levelLimits.js'

const DAY_MS = 86_400_000
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/

/** `DAILY_ROTATIONS` in src/levels/daily.ts. */
export const DAILY_ROTATIONS: readonly { from: string; worlds: number }[] = [
  { from: '1970-01-01', worlds: 3 },
  { from: '2027-01-01', worlds: 10 },
]

/** The registry's levels in campaign order: `LEVEL_LIMITS` is generated from it in that order. */
const LEVELS = Object.keys(LEVEL_LIMITS)

const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10)

/** A real UTC date as `YYYY-MM-DD` (`dailyKey`'s format). */
export function isDayKey(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY_KEY.test(v)) return false
  const t = Date.parse(`${v}T00:00:00Z`)
  return Number.isFinite(t) && dayOf(t) === v
}

const dayNumber = (key: string): number => Math.round(Date.parse(`${key}T00:00:00Z`) / DAY_MS)

export function dayLevel(key: string): string {
  const day = dayNumber(key)
  let rotation = DAILY_ROTATIONS[0]
  for (const r of DAILY_ROTATIONS) if (dayNumber(r.from) <= day) rotation = r
  return LEVELS[(day - dayNumber(rotation.from)) % rotation.worlds]
}

/**
 * Why a daily score for `day` on `level` is refused, or null to take it: only today's or yesterday's daily (UTC, from
 * `now`), so a run started before midnight still counts, and only on that day's level.
 */
export function dailyError(day: unknown, level: string, now: number): string | null {
  if (!isDayKey(day)) return 'bad daily'
  if (day !== dayOf(now) && day !== dayOf(now - DAY_MS)) return 'daily closed'
  if (dayLevel(day) !== level) return "not that day's level"
  return null
}
