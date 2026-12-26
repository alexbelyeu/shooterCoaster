/**
 * Trick shots (#2459): how a kill was made pays, not only how often. Pure: names a kill from what the game knows the moment it
 * lands. `trickView.hot.ts` reads that off the view; `EnemyBase` pays the trick on the kill's own points and popup.
 */
import type { EnemyType } from '@/types/level'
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

/** What a world's own trick is judged by, besides the view. One object, reused: keep none of it. */
export interface TrickKill extends TrickView {
  type: EnemyType
  /** Where it was hit. */
  at: Readonly<{ x: number; y: number; z: number }>
  /** A balloon's colour, by number. */
  colour: number
  /** The one thing its world's trick asks of it, as the enemy last set it in its group's `userData.trick`; 0 when it sets none. */
  trait: number
  /** Whether it leaves an ice statue (level 4). */
  freezes: boolean
}

/** One world's own trick (#2734, `biomes/<world>/trick.ts`, in its chunk), no two on one idea (`docs/LEVEL-KIT.md`). */
export interface WorldTrick {
  /** No longer than the shared calls, which are laid out clear of the HUD (#2513). */
  call: string
  /** Whether this kill is one. Asked once on every aimed kill, in order. */
  earned: (kill: TrickKill) => boolean
  /** Forgets the last run, for a trick that remembers kills. */
  reset?: () => void
}

/** World units ahead a Long Shot starts at. */
export const LONG_SHOT_DEPTH = 600
/** Game seconds of view left, at most, for a Last Chance. */
export const LAST_CHANCE_S = 1
/** Game seconds from one trick to the next: each call is read before the next, and tricks stay a treat on top of the chain. */
export const TRICK_GAP_S = 4
/** The same trick again waits longer, so the commonest on a level leaves room for the others. */
export const SAME_TRICK_GAP_S = 6
/** A world's own trick again waits longest: it is the treat of the ride. */
export const WORLD_TRICK_GAP_S = 10
/** The most calls a run has room for: every level's `maxScore` counts this many. */
export const TRICKS_PER_RUN = Math.floor(RUN_SECONDS / TRICK_GAP_S) + 1

let lastAt = -Infinity
let lastCall: string | null = null
let lastPull: number | null = null
/** When the world's trick was last called, and a shared one last given up for it. */
let worldAt = -Infinity
let gaveUpAt = -Infinity
/** World's calls made where no shared one was due: each takes the place of the next that is, so a run has no more calls for them. */
let owed = 0
/** The world last asked, whose trick a new run resets. */
let asked: WorldTrick | undefined

/** A new run: nothing of the last one's calls holds. */
export function resetTricks(): void {
  lastAt = worldAt = gaveUpAt = -Infinity
  lastCall = lastPull = null
  owed = 0
  asked?.reset?.()
}

/**
 * The call of the trick a kill earns, or null. `pull` is the trigger pull that made it, null for a kill nobody aimed (a Showstopper's, a
 * burst's extras, one a set piece made): never a trick. `named`: the kill has a name of its own, and is no trick besides. The gap keeps
 * a pull's third kill from paying again.
 */
export function trickFor(kill: TrickKill, pull: number | null, now: number, world?: WorldTrick, named = false): string | null {
  if (pull === null) return null
  asked = world
  const own = world?.earned(kill) ?? false
  if (named) return null
  const again = pull === lastPull
  lastPull = pull
  const shared = again ? TRICKS.twoForOne
    : kill.leavesIn <= LAST_CHANCE_S ? TRICKS.lastChance
    : kill.depth >= LONG_SHOT_DEPTH ? TRICKS.longShot
    : null
  const due = shared !== null && now - Math.max(lastAt, gaveUpAt) >= (shared === lastCall ? SAME_TRICK_GAP_S : TRICK_GAP_S)
  if (world && own && now - lastAt >= TRICK_GAP_S && now - worldAt >= WORLD_TRICK_GAP_S) {
    if (!due) owed++
    worldAt = now
    return called(world.call, now)
  }
  if (!due) return null
  if (owed > 0) {
    owed--
    gaveUpAt = now
    lastCall = shared
    return null
  }
  return called(shared, now)
}

function called(call: string, now: number): string {
  lastAt = now
  lastCall = call
  return call
}
