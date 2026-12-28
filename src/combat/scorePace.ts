/**
 * Race your best (#2944): a level's best campaign run as its score at each second of the ride, kept in localStorage beside
 * its ghost, and what the HUD and the results say about a run set against it. One timeline per level, like the board: a
 * Night Ride races the best run whether that was ridden by day or by night. The recorder is `ghostTrack.hot.ts`.
 */
import { RUN_SECONDS } from '@/levels/pacing'
import { fmt } from '@/ui/fmt'
import { GHOST_KEY } from './ghostKey'
import { scoreMarks } from './ghostTrack.hot'

/** Under the ghosts' prefix, so `clearGhosts` wipes it too. */
export const PACE_KEY = `${GHOST_KEY}pace:`
/** How many times a ride the HUD makes a moment of taking the lead, and the seconds each one stays up. */
const LEADS_SHOWN = 2
const LEAD_S = 2
/** The stretch of the ride the results put a win or a loss down to, in seconds. */
const STRETCH_S = 10

/** The run just recorded, its final score last. */
export function finishedPace(score: number): number[] {
  return [...scoreMarks.at.subarray(0, scoreMarks.count), score]
}

/** A full or blocked storage just means no race. */
export function savePace(levelId: string, pace: number[]): void {
  try {
    localStorage.setItem(PACE_KEY + levelId, JSON.stringify(pace))
  } catch {
    // no race next time
  }
}

/** The level's timeline, or null unless it is whole and ends on `best`: one left by an older best is no race. */
export function loadPace(levelId: string, best: number): number[] | null {
  try {
    // Anything but a list has no `every`, which throws like bad JSON does.
    const pace = JSON.parse(localStorage.getItem(PACE_KEY + levelId) ?? '') as number[]
    return pace.every(Number.isFinite) && pace[pace.length - 1] === best ? pace : null
  } catch {
    return null
  }
}

/** A run over early keeps its final score to the end of the ride. */
const at = (pace: number[], second: number) => pace[Math.min(second, pace.length - 1)]

/**
 * The line under the score as `second` begins, `run` holding the score at each second up to it; null while neither run has scored.
 * `lead`: the run has just passed the best from behind. Worked out from the whole run, so a pause can't repeat or lose it.
 */
export function raceLine(run: ArrayLike<number>, second: number, best: number[]): { text: string; lead: boolean } | null {
  let gap = 0
  let behind = false
  let leads = 0
  let ledAt = -LEAD_S
  for (let s = 0; s <= second; s++) {
    gap = Math.round(run[s] - at(best, s))
    if (gap < 0) behind = true
    else if (gap > 0 && behind) {
      behind = false
      if (++leads <= LEADS_SHOWN) ledAt = s
    }
  }
  if (gap < 0) return { text: `${fmt(-gap)} behind your best`, lead: false }
  if (gap === 0) return run[second] ? { text: 'Level with your best', lead: false } : null
  const lead = second - ledAt < LEAD_S
  return { text: lead ? `You're in front by ${fmt(gap)}!` : `${fmt(gap)} ahead of your best`, lead }
}

/** The results' line on the stretch that decided the race, in the timer's seconds to go; null on a dead heat. */
export function raceVerdict(run: number[], best: number[]): string | null {
  const gap = (s: number) => at(run, s) - at(best, s)
  const won = Math.sign(gap(RUN_SECONDS))
  let from = 0
  let swing = 0
  for (let s = 0; s <= RUN_SECONDS - STRETCH_S; s++) {
    const d = Math.round(won * (gap(s + STRETCH_S) - gap(s)))
    if (d > swing) {
      from = s
      swing = d
    }
  }
  if (!swing) return null
  return `You ${won > 0 ? 'won' : 'lost'} it with ${RUN_SECONDS - from} seconds to go: ${fmt(swing)} in the next ten`
}
