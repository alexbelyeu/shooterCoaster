/**
 * Flees a predator (#1614, level 3): a flying-fish shoal (`EnemyWave.shoal`) waits under the water, a dark shimmer and no
 * target. A shark within `reach` of one of its fish sets that fish off, and each fish that leaps sets off its neighbours
 * (within `neighbour`) `ripple` seconds later, so the burst runs out through the shoal from the shark's side. Each leaps in
 * a fan ahead of the shark (`fleeHeading`). A shoal no shark reaches within `waitSeconds` (its hunter shot first) slips
 * away under the surface and is gone, never a target.
 *
 * Every shark alive joins `SHARKS` and posts where it is and its heading each frame (`postShark`); a shot one stops counting
 * at the hit (`sharkDown`). Every shoal fish joins `SHOAL` and asks `shoalStep` each frame where it stands. A hunting shark
 * (`EnemyWave.hunts`) swims at the nearest waiting fish (`huntTarget`). Times are game seconds.
 */
export const SHOAL_FLEE = {
  /** How near (in plan) a shark sets a waiting fish off. */
  reach: 110,
  /** A leaping fish sets off the waiting ones this near it, this many seconds after its own leap. */
  neighbour: 140,
  ripple: 0.08,
  /** The fan ahead of the shark: a fish this far to the side of its path (or further) turns the whole `fan` radians out. */
  fan: 0.9,
  fanWidth: 160,
  /** A shoal no shark reaches in this long slips away, fading out over `awaySeconds`. */
  waitSeconds: 9,
  awaySeconds: 1.5,
  /** A hunting shark's speed (units a second), how long it hunts at most, and how far it looks for a shoal. */
  huntSpeed: 55,
  huntSeconds: 8,
  huntRange: 1500,
  /** The flee's first leap, in `FlyingFish`'s units (a 60th of a second): its rise, the rise's spread either way, and its run. */
  leapRise: 3,
  leapRiseJitter: 0.5,
  leapRun: 2.2,
} as const

export const SHOAL_STAGE = { under: 0, burst: 1, away: 2 } as const
export type ShoalStage = (typeof SHOAL_STAGE)[keyof typeof SHOAL_STAGE]

export interface SharkPost {
  x: number
  z: number
  /** Its heading in plan (unnormalised). */
  dirX: number
  dirZ: number
  /** Posted and not shot: it can set a shoal off. */
  live: boolean
}

export interface ShoalFish {
  x: number
  z: number
  stage: ShoalStage
  /** Game time it first waited, it leapt, and it started away; -1 not yet. */
  joinedAt: number
  burstAt: number
  awayAt: number
  /** The shark it fled: where it was and its heading as the burst reached this fish. */
  fromX: number
  fromZ: number
  dirX: number
  dirZ: number
  /** Set off by the shark itself, not a neighbour: the burst's first splash. */
  first: boolean
}

/** A shark's post, once as it mounts. */
export function createSharkPost(): SharkPost {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per shark, as it mounts
  return { x: 0, z: 0, dirX: 0, dirZ: 1, live: false }
}

/** A shoal fish waiting at (`x`, `z`), once as it mounts. */
export function createShoalFish(x: number, z: number): ShoalFish {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per fish, as it mounts
  return { x, z, stage: SHOAL_STAGE.under, joinedAt: -1, burstAt: -1, awayAt: -1, fromX: 0, fromZ: 0, dirX: 0, dirZ: 1, first: false }
}

/** Every shark alive on the level, and every shoal fish. */
export const SHARKS: SharkPost[] = []
export const SHOAL: ShoalFish[] = []

export function join<T>(list: T[], item: T): void {
  list.push(item)
}

export function leave<T>(list: T[], item: T): void {
  const i = list.indexOf(item)
  if (i >= 0) list.splice(i, 1)
}

export function postShark(s: SharkPost, x: number, z: number, dirX: number, dirZ: number): void {
  s.x = x
  s.z = z
  s.dirX = dirX
  s.dirZ = dirZ
  s.live = true
}

/** Shot: it sets no shoal off from the hit on, though its body stays a moment in the kill pop. */
export function sharkDown(s: SharkPost): void {
  s.live = false
}

function burst(f: ShoalFish, time: number, fromX: number, fromZ: number, dirX: number, dirZ: number, first: boolean): ShoalStage {
  f.stage = SHOAL_STAGE.burst
  f.burstAt = time
  f.fromX = fromX
  f.fromZ = fromZ
  f.dirX = dirX
  f.dirZ = dirZ
  f.first = first
  return f.stage
}

/**
 * Where a shoal fish stands at `time`: still under; set off by a live shark within `reach` or a neighbour that leapt at
 * least `ripple` ago (`burst`, for good); or, once `waitSeconds` pass with neither, slipping `away` (for good).
 */
export function shoalStep(f: ShoalFish, time: number, sharks: readonly SharkPost[] = SHARKS, shoal: readonly ShoalFish[] = SHOAL): ShoalStage {
  if (f.stage !== SHOAL_STAGE.under) return f.stage
  if (f.joinedAt < 0) f.joinedAt = time
  const reach2 = SHOAL_FLEE.reach * SHOAL_FLEE.reach
  for (const s of sharks) {
    if (s.live && (s.x - f.x) ** 2 + (s.z - f.z) ** 2 <= reach2) return burst(f, time, s.x, s.z, s.dirX, s.dirZ, true)
  }
  const near2 = SHOAL_FLEE.neighbour * SHOAL_FLEE.neighbour
  for (const g of shoal) {
    if (g === f || g.stage !== SHOAL_STAGE.burst || time - g.burstAt < SHOAL_FLEE.ripple) continue
    if ((g.x - f.x) ** 2 + (g.z - f.z) ** 2 <= near2) return burst(f, time, g.fromX, g.fromZ, g.dirX, g.dirZ, false)
  }
  if (time - f.joinedAt >= SHOAL_FLEE.waitSeconds) {
    f.stage = SHOAL_STAGE.away
    f.awayAt = time
  }
  return f.stage
}

/** How far a fish slipping away is through its going, 0 to 1 (gone). */
export function awayProgress(f: ShoalFish, time: number): number {
  return f.awayAt < 0 ? 0 : Math.min(1, (time - f.awayAt) / SHOAL_FLEE.awaySeconds)
}

/** The waiting fish nearest (`x`, `z`) within `huntRange`, or null: a hunting shark's mark. */
export function huntTarget(x: number, z: number, shoal: readonly ShoalFish[] = SHOAL): ShoalFish | null {
  let best: ShoalFish | null = null
  let bestD2 = SHOAL_FLEE.huntRange * SHOAL_FLEE.huntRange
  for (const f of shoal) {
    if (f.stage !== SHOAL_STAGE.under) continue
    const d2 = (f.x - x) ** 2 + (f.z - z) ** 2
    if (d2 < bestD2) {
      best = f
      bestD2 = d2
    }
  }
  return best
}

/**
 * The heading (`atan2(dz, dx)`, `FlyingFish`'s move angle) a fish leaps on as it flees: the shark's, turned out to the fish's
 * side of the shark's path by up to `fan` radians, so the shoal bursts in a fan ahead of it.
 */
export function fleeHeading(f: ShoalFish): number {
  const len = Math.hypot(f.dirX, f.dirZ) || 1
  const hx = f.dirX / len
  const hz = f.dirZ / len
  const side = hx * (f.z - f.fromZ) - hz * (f.x - f.fromX)
  const turn = SHOAL_FLEE.fan * Math.max(-1, Math.min(1, side / SHOAL_FLEE.fanWidth))
  return Math.atan2(hz, hx) + turn
}
