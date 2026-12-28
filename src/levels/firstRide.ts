import type { RunMode, ScoreEntry } from '@/types/game'

/** A rider who has never finished level 1, which the campaign opens with, on its plain campaign ride (#2966): the fair introduces itself one act at a time. */
export function isFirstRide(levelId: string, mode: RunMode, savedScores: Readonly<Record<string, ScoreEntry>>): boolean {
  return levelId === 'level1' && mode.mode === 'campaign' && !mode.rule && mode.beat === undefined && !savedScores.level1
}

/** Which call the barker's board and bell start at: a first ride's is the fourth, at 21 s, with the aim and a chain to find first. The calls before it still pay, so every ride scores alike. */
export const firstHeard = (firstRide: boolean) => (firstRide ? 3 : 0)
