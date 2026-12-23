/**
 * Trick shots (#2459): how a kill was made pays, not only how often. Pure: names a kill from what the game knows the moment it
 * lands. `trickView.hot.ts` reads that off the view; `EnemyBase` pays the trick on the kill's own points and popup.
 */

export type TrickId = 'twoForOne' | 'lastChance' | 'longShot'

export interface Trick {
  /** Points on top of the kill's, before the combo multiplier. */
  points: number
  /** The showman's call, over the kill's popup. */
  label: string
}

export const TRICKS: Readonly<Record<TrickId, Trick>> = {
  twoForOne: { points: 30, label: 'Two for One!' },
  lastChance: { points: 30, label: 'Last Chance!' },
  longShot: { points: 30, label: 'Long Shot!' },
}

/** A target as the rider sees it. */
export interface TrickView {
  /** World units ahead. */
  depth: number
  /** Game seconds until the ride takes it out of view, Infinity when it isn't on its way out. */
  leavesIn: number
}

/** World units ahead a Long Shot starts at. */
export const LONG_SHOT_DEPTH = 650
/** Game seconds of view left, at most, for a Last Chance. */
export const LAST_CHANCE_S = 1
/** Game seconds from one trick to the next: each call is read before the next, and tricks stay a treat on top of the chain. */
export const TRICK_GAP_S = 5

let lastAt = -Infinity
let lastPull: number | null = null

/**
 * The trick a kill earns, or null. `pull` is the trigger pull that made it, null for a kill nobody aimed (a Showstopper's, a
 * burst's extras, one a set piece made): never a trick. The gap keeps a pull's third kill from paying again.
 */
export function trickFor(view: TrickView, pull: number | null, now: number): Trick | null {
  if (pull === null) return null
  const again = pull === lastPull
  lastPull = pull
  // A new run's clock starts over.
  if (now >= lastAt && now - lastAt < TRICK_GAP_S) return null
  const trick = again ? TRICKS.twoForOne
    : view.leavesIn <= LAST_CHANCE_S ? TRICKS.lastChance
    : view.depth >= LONG_SHOT_DEPTH ? TRICKS.longShot
    : null
  if (trick) lastAt = now
  return trick
}
