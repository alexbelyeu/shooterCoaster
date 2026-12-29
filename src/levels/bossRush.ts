/** Boss Rush (#1011): every level's boss back to back in campaign order against the clock, each stage with no waves. */
import type { BossType } from '@/types/level'
import { RUN_SECONDS } from './pacing'

/** Seconds of ride each stage starts before its boss arrives: the boss's tell and a look at the track. */
export const STAGE_LEAD_SECONDS = 5

/** The stars every level needs to open the rush: one each, so reaching the end of the campaign opens it (#2356). */
export const RUSH_STARS = 1

export interface RushLevel {
  id: string
  boss?: { type: BossType; at: number }
}

export interface RushStage {
  levelId: string
  /** Level time the stage's ride and timer start at. */
  startAt: number
}

/** In the order given: the campaign's, `getAllLevels()`. */
export function rushStages(levels: readonly RushLevel[]): RushStage[] {
  return levels.flatMap((l) => (l.boss ? [{ levelId: l.id, startAt: Math.max(0, l.boss.at - STAGE_LEAD_SECONDS) }] : []))
}

/** The levels still short of `need` stars: what a mode's locked ticket waits on. */
export function ridesLeft<L extends Pick<RushLevel, 'id'>>(levels: readonly L[], stars: (levelId: string) => number, need: number): L[] {
  return levels.filter((l) => stars(l.id) < need)
}

/** Whether the stars open the rush now. A new level asks again, so the store keeps the rush open once it has opened (#1221). */
export function rushUnlocked(levels: readonly Pick<RushLevel, 'id'>[], stars: (levelId: string) => number): boolean {
  return levels.length > 0 && ridesLeft(levels, stars, RUSH_STARS).length === 0
}

/** The stage list a time was set on (#1221): a time over other stages is no best on these. The Grand Tour keys its best the same way. */
export function rushKey(stages: readonly Pick<RushStage, 'levelId'>[]): string {
  return stages.map((s) => s.levelId).join(',')
}

export interface RushBest {
  seconds: number
  /** `rushKey` of the stages it was set on. */
  stages: string
}

/** The saved best's time on the stages `key` names; null when it was set on others. */
export function bestOn(best: RushBest | null, key: string): number | null {
  return best !== null && best.stages === key ? best.seconds : null
}

/** `endedAt` is its boss's clear or the timer's end (a frame can run past it). */
export function stageSeconds(stage: Pick<RushStage, 'startAt'>, endedAt: number): number {
  return Math.max(0, Math.min(endedAt, RUN_SECONDS) - stage.startAt)
}

/** Stages behind a rush that ended on stage `stage` (0-based), its boss beaten or not. */
export function stagesCleared(stage: number, bossBeaten: boolean): number {
  return stage + (bossBeaten ? 1 : 0)
}

export function rushComplete(stage: number, bossBeaten: boolean, total: number): boolean {
  return stagesCleared(stage, bossBeaten) === total
}

export function isNewBest(seconds: number, best: number | null): boolean {
  return best === null || seconds < best
}

/** The saved best after a rush on the stages `key` names: only a whole rush (every stage cleared) sets a time. */
export function bestAfter(best: RushBest | null, seconds: number, complete: boolean, key: string): RushBest | null {
  return complete && isNewBest(seconds, bestOn(best, key)) ? { seconds, stages: key } : best
}

/** A saved best reads back only with a positive time and its stages; a bare number (saved before #1221) is dropped. */
export function sanitizeRushBest(value: unknown): RushBest | null {
  if (typeof value !== 'object' || value === null) return null
  const { seconds, stages } = value as Record<string, unknown>
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 && typeof stages === 'string' && stages !== ''
    ? { seconds, stages }
    : null
}

/** `1:23.4`: minutes, seconds and tenths (rounded down, so a shown time is never better than the run). */
export function formatRushTime(seconds: number): string {
  const tenths = Math.floor(Math.max(0, seconds) * 10 + 1e-6)
  const minutes = Math.floor(tenths / 600)
  const rest = tenths - minutes * 600
  const secs = Math.floor(rest / 10)
  return `${minutes}:${String(secs).padStart(2, '0')}.${rest % 10}`
}

/** The HUD's line under the score (#3021). The time so far is in whole seconds, rounded down: the HUD hears the clock once a second. */
export function rushTimeLine(seconds: number, best: number | null): string {
  const soFar = formatRushTime(seconds).slice(0, -2)
  return best === null ? `${soFar} on the clock` : `${soFar}, best ${formatRushTime(best)}`
}
