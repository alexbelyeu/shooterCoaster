/**
 * The Grand Tour (#1299): every world's ride back to back in campaign order, waves on, one score. Only the last world's
 * boss comes out; every other stage runs its ride to the timer's end. Opened by 2 stars on every level (#2356).
 */
import { ridesLeft, rushKey, type RushLevel } from './bossRush'

export interface TourStage {
  levelId: string
  /** Whether the stage's boss comes out: the last world's only. */
  boss: boolean
}

/** In the order given: the campaign's, `getAllLevels()`. Each stage is its level's whole ride, from the station. */
export function tourStages(levels: readonly RushLevel[]): TourStage[] {
  return levels.map((l, i) => ({ levelId: l.id, boss: i === levels.length - 1 && l.boss !== undefined }))
}

export const TOUR_STARS = 2

/** Whether the stars open the tour now; the store keeps it open once it has opened (`grandTourUnlocked`), as it does the rush. */
export function tourUnlocked(levels: readonly Pick<RushLevel, 'id'>[], stars: (levelId: string) => number): boolean {
  return levels.length > 0 && ridesLeft(levels, stars, TOUR_STARS).length === 0
}

/** The worlds a score was set over: a best from before a world was added counts as none on today's tour. */
export const tourKey = rushKey

export interface TourBest {
  score: number
  /** `tourKey` of the stages it was set on. */
  stages: string
}

/** The saved best's score on the stages `key` names; null when it was set on others. */
export function tourBestOn(best: TourBest | null, key: string): number | null {
  return best !== null && best.stages === key ? best.score : null
}

export function isNewTourBest(score: number, best: number | null): boolean {
  return score > (best ?? 0)
}

/** The saved best after a tour on the stages `key` names: a higher score replaces it. */
export function tourBestAfter(best: TourBest | null, score: number, key: string): TourBest | null {
  return isNewTourBest(score, tourBestOn(best, key)) ? { score, stages: key } : best
}

/** A saved best reads back only with a positive score and its stages. */
export function sanitizeTourBest(value: unknown): TourBest | null {
  if (typeof value !== 'object' || value === null) return null
  const { score, stages } = value as Record<string, unknown>
  return typeof score === 'number' && Number.isFinite(score) && score > 0 && typeof stages === 'string' && stages !== ''
    ? { score, stages }
    : null
}
