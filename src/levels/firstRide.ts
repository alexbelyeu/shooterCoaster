import type { RunMode, ScoreEntry } from '@/types/game'
import type { BarkerCall } from './barkerCall'

/** Level seconds before which a first ride's barker is silent: the aim and the first chain come first. */
export const FIRST_RIDE_CALLS_FROM = 20

/** A rider who has never finished a campaign ride, on the plain campaign ride of level 1 (#2966): the fair introduces itself one act at a time. */
export function isFirstRide(levelId: string, mode: RunMode, savedScores: Readonly<Record<string, ScoreEntry>>): boolean {
  return levelId === 'level1' && mode.mode === 'campaign' && !mode.rule && !mode.guest && mode.beat === undefined && Object.keys(savedScores).length === 0
}

/** The run's calls that the board shows and the bell rings. The others still pay, so a first ride scores as any other does. */
export function heardCalls(calls: readonly BarkerCall[], firstRide: boolean): readonly BarkerCall[] {
  return firstRide ? calls.filter((c) => c.from >= FIRST_RIDE_CALLS_FROM) : calls
}
