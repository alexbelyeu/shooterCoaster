/**
 * Trick shots (#2459): how a kill was made pays, not only how often. Pure: names a kill from what the game knows the moment it
 * lands. `trickView.hot.ts` reads that off the view; `EnemyBase` pays the trick on the kill's own points and popup.
 */
import { RUN_SECONDS } from '@/levels/pacing'

export type TrickId = 'twoForOne' | 'lastChance' | 'longShot'

/** Each trick's call, over the kill's popup. */
export const TRICKS: Readonly<Record<TrickId, string>> = {
  twoForOne: 'Two for One!',
  lastChance: 'Last Chance!',
  longShot: 'Long Shot!',
}

/** Points any trick pays on top of the kill's, before the combo multiplier. */
export const TRICK_POINTS = 35

/** A target as the rider sees it. */
export interface TrickView {
  /** World units ahead. */
  depth: number
  /** Game seconds until the ride takes it out of view, Infinity when it isn't on its way out. */
  leavesIn: number
}

/** World units ahead a Long Shot starts at. */
export const LONG_SHOT_DEPTH = 600
/** Game seconds of view left, at most, for a Last Chance. */
export const LAST_CHANCE_S = 1
/** Game seconds from one trick to the next: each call is read before the next, and tricks stay a treat on top of the chain. */
export const TRICK_GAP_S = 4
/** The same trick again waits longer, so the commonest on a level leaves room for the others. */
export const SAME_TRICK_GAP_S = 6
/** The most calls a run has room for: every level's `maxScore` counts this many. */
export const TRICKS_PER_RUN = Math.floor(RUN_SECONDS / TRICK_GAP_S) + 1

let lastAt = -Infinity
let lastCall: string | null = null
let lastPull: number | null = null

/**
 * The call of the trick a kill earns, or null. `pull` is the trigger pull that made it, null for a kill nobody aimed (a Showstopper's, a
 * burst's extras, one a set piece made): never a trick. The gap keeps a pull's third kill from paying again.
 */
export function trickFor(view: TrickView, pull: number | null, now: number): string | null {
  if (pull === null) return null
  const again = pull === lastPull
  lastPull = pull
  const trick = again ? TRICKS.twoForOne
    : view.leavesIn <= LAST_CHANCE_S ? TRICKS.lastChance
    : view.depth >= LONG_SHOT_DEPTH ? TRICKS.longShot
    : null
  const gap = trick === lastCall ? SAME_TRICK_GAP_S : TRICK_GAP_S
  // A clock behind the last call's is a new run's.
  if (!trick || (now >= lastAt && now - lastAt < gap)) return null
  lastAt = now
  lastCall = trick
  return trick
}
