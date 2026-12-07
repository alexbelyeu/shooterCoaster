/**
 * Imps feed the golem (#1611, level 5, `feeds-another`): a fire imp with a lava golem within `GOLEM_FEED.reach` breaks off
 * its darting and hops straight to it along the ground, then dives into its cracks with a flare. Each imp a golem swallows
 * (at most `maxFeeds`) makes it glow hotter, grow by `grow` and take one more hit, and adds the imp's own worth to its kill:
 * shoot the imps on their way, or let them feed and take one bigger prize. Feeding moves points, never makes them, so
 * `maxScore` (every imp and every golem shot) stays the true maximum, and a fed golem's kill is bounded by `golemWorth` at
 * `maxFeeds` (`scoreLimits.ts`).
 *
 * Every golem alive joins `GOLEMS` (`joinGolems`) and posts where it is each frame it walks (`postGolem`); one that stops
 * posting (shot, or sinking back into the crust) stops drawing imps. An imp asks `hungryGolem` for its target each frame,
 * steps toward it with `feedStep`, and on arrival calls `swallow`, which may refuse it (the golem filled up meanwhile).
 * Times are game seconds.
 */
import { SCORE_VALUES } from '@/levels/scoring'

export const GOLEM_FEED = {
  /** Imps a golem can swallow. */
  maxFeeds: 3,
  /** How far (units, in plan) an imp sees a golem from. */
  reach: 700,
  /** How close (units, in plan, from the golem's centre) an imp dives in. */
  swallow: 70,
  /** An imp's hop toward its golem (units a game second): steadier than its darting, so the path reads. */
  speed: 200,
  /** Each feed's growth, as a share of the golem's size. */
  grow: 0.15,
  /** Each feed adds a fed imp's worth to the golem's kill. */
  worth: SCORE_VALUES.fireImp,
  /** Each feed's rise in the seams' glow, as a share of the base glow. */
  heat: 0.45,
  /** Seconds since its last post that a golem still counts as walking: a shot or sinking one stops posting. */
  postedWithin: 0.5,
} as const

export interface FeedingGolem {
  x: number
  z: number
  /** Game time of its last post, -1 never. */
  postedAt: number
  /** Imps swallowed. */
  feeds: number
  /** Hits taken on its stored heat (an absorbed hit spends one feed's extra hit, not its worth). */
  spent: number
  /** Called as it swallows an imp, with its new feed count (the golem grows and brightens). */
  onFeed: ((feeds: number) => void) | null
}

export function createFeedingGolem(): FeedingGolem {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per golem, as it mounts
  return { x: 0, z: 0, postedAt: -1, feeds: 0, spent: 0, onFeed: null }
}

/** Every golem alive on the level. */
export const GOLEMS: FeedingGolem[] = []

export function joinGolems(g: FeedingGolem): void {
  GOLEMS.push(g)
}

export function leaveGolems(g: FeedingGolem): void {
  const i = GOLEMS.indexOf(g)
  if (i >= 0) GOLEMS.splice(i, 1)
}

export function postGolem(g: FeedingGolem, x: number, z: number, time: number): void {
  g.x = x
  g.z = z
  g.postedAt = time
}

/** Walking at `time` (posted within `postedWithin`) and with room for another imp. */
export function hungry(g: FeedingGolem, time: number): boolean {
  return g.postedAt >= 0 && time - g.postedAt <= GOLEM_FEED.postedWithin && g.feeds < GOLEM_FEED.maxFeeds
}

/** The nearest hungry golem within `reach` of (x, z), or null: the imp then keeps its own darting. */
export function hungryGolem(x: number, z: number, time: number, golems: readonly FeedingGolem[] = GOLEMS): FeedingGolem | null {
  let best: FeedingGolem | null = null
  let bestSq = GOLEM_FEED.reach * GOLEM_FEED.reach
  for (const g of golems) {
    if (!hungry(g, time)) continue
    const dx = g.x - x
    const dz = g.z - z
    const d = dx * dx + dz * dz
    if (d <= bestSq) {
      bestSq = d
      best = g
    }
  }
  return best
}

/**
 * One frame of an imp's hop to `g`: moves `pos` (x, z) up to `speed * dt` toward it and returns true once it is within
 * `swallow` (it is then at the golem's edge, not inside it).
 */
export function feedStep(pos: { x: number; z: number }, g: FeedingGolem, dt: number, speed: number = GOLEM_FEED.speed): boolean {
  const dx = g.x - pos.x
  const dz = g.z - pos.z
  const d = Math.hypot(dx, dz)
  if (d <= GOLEM_FEED.swallow) return true
  const step = Math.min(speed * dt, d - GOLEM_FEED.swallow)
  pos.x += (dx / d) * step
  pos.z += (dz / d) * step
  return d - step <= GOLEM_FEED.swallow
}

/** The killing shot went through: the golem stops being hungry at once, so an imp arriving in the next instants keeps hunting and is scored. */
export function golemDied(g: FeedingGolem): void {
  g.postedAt = -1
}

/** The imp dives in: true and one more feed if the golem still has room at `time`, else false (it keeps hunting). */
export function swallow(g: FeedingGolem, time: number): boolean {
  if (!hungry(g, time)) return false
  g.feeds++
  g.onFeed?.(g.feeds)
  return true
}

/** Its kill's points with `feeds` imps in it: its own and every imp's. */
export const golemWorth = (base: number, feeds: number) => base + feeds * GOLEM_FEED.worth

/** Its size with `feeds` imps in it. */
export const golemScale = (feeds: number) => 1 + feeds * GOLEM_FEED.grow

/** Its seams' glow with `heat` feeds still burning in it, on a base glow. */
export const golemGlow = (base: number, heat: number) => base * (1 + heat * GOLEM_FEED.heat)

/** A hit on it: true when it absorbs the hit (it still has a feed's extra hit left) and lives on, spending that hit. */
export function absorbFeedHit(g: FeedingGolem): boolean {
  if (g.spent >= g.feeds) return false
  g.spent++
  return true
}
