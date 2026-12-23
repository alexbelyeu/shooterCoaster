/**
 * The Showstopper (#2353): a long chain loads one big shot, held until the player fires it. The pure rules: when a chain
 * loads one, and what a blast hits. `showstopperBlast.ts` fires it; the store holds it (`showstopper`).
 */
import type { CollisionTarget } from './CollisionManager'

/** Emitted before the blast's hits, which its sound folds in. */
export const SHOWSTOPPER_FIRED_EVENT = 'showstopper:fired'

/** The first load comes with the first milestone's call (`comboMilestones.ts`), then one more every `EVERY` links (a daily house rule can shorten it, #2417). */
const FIRST = 25
const EVERY = 50
/** The blast's radius in half screen heights: a third of the screen's height across. */
export const BLAST_RADIUS = 1 / 3
/** What one blast is worth on an open boss weak point. Five took level 5's Titan down in 9.9 s, under the 10 s a boss must last. */
export const BOSS_HITS = 4
/** More hits than any armour takes (a charging jelly, a fed golem, a thunderhead). */
const KILL_HITS = 12

/** Whether a chain growing from `from` to `to` links loads one: at 25, 75, 125 and on by default. */
export function loadsShowstopper(from: number, to: number, every = EVERY): boolean {
  const loads = (n: number) => Math.floor((n - FIRST) / every)
  return to >= FIRST && loads(to) > loads(from)
}

/** Whether a target `dx`, `dy` from the aim with radius `r` on screen touches the blast, all in half screen heights. */
export function inBlast(dx: number, dy: number, r: number): boolean {
  return Math.hypot(dx, dy) <= BLAST_RADIUS + r
}

/**
 * The most hits a blast puts on a target in it (it stops once the target is down): 0 for what it must leave alone, a
 * bystander, a decoy, a boss's shut hatch, and what the player picks for themselves (a pickup, the junction, a set piece).
 */
export function blastHits({ kind, weakPoint }: Pick<CollisionTarget, 'kind' | 'weakPoint'>): number {
  if (weakPoint) return BOSS_HITS
  return kind === undefined || kind === 'bonus' || kind === 'statue' ? KILL_HITS : 0
}
