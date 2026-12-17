/**
 * Flees a predator (#1614, level 3): a flying-fish shoal (`EnemyWave.shoal`) waits under the water, a dark shimmer and no
 * target. A shark within `reach` of one of its fish sets that fish off, and each fish that leaps sets off its neighbours
 * (within `neighbour`) `ripple` seconds later, so the burst runs out through the shoal from the shark's side. Each leaps in
 * a fan ahead of the shark (`fleeHeading`). A shoal no shark reaches within `waitSeconds` (its hunter shot first) is
 * gone under the surface (`away`), never a target.
 *
 * Every shoal fish joins `SHOAL` and asks `shoalStep` each frame where it stands; every shark swimming calls `scareShoal`
 * each frame (a shot one stops at the hit). A hunting shark (`EnemyWave.hunts`) swims at the nearest waiting fish
 * (`huntTarget`). Times are game seconds.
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
  /** A shoal no shark reaches in this long is gone. */
  waitSeconds: 9,
  /** A hunting shark's speed (units a second). */
  huntSpeed: 55,
  /** The flee's first leap's rise, in `FlyingFish`'s units (a 60th of a second), and its spread either way. */
  leapRise: 3.2,
  leapRiseJitter: 0.5,
} as const

export const SHOAL_STAGE = { under: 0, burst: 1, away: 2 } as const
export type ShoalStage = (typeof SHOAL_STAGE)[keyof typeof SHOAL_STAGE]

export interface ShoalFish {
  x: number
  z: number
  stage: ShoalStage
  /** Game time it first waited and it leapt; -1 not yet. */
  joinedAt: number
  burstAt: number
  /** The shark it fled: where it was and its heading as the burst reached this fish. */
  fromX: number
  fromZ: number
  dirX: number
  dirZ: number
}

/** A shoal fish waiting at (`x`, `z`), once as it mounts. */
export function createShoalFish(x: number, z: number): ShoalFish {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per fish, as it mounts
  return { x, z, stage: SHOAL_STAGE.under, joinedAt: -1, burstAt: -1, fromX: 0, fromZ: 0, dirX: 0, dirZ: 1 }
}

/** Every shoal fish on the level. */
export const SHOAL: ShoalFish[] = []

function burst(f: ShoalFish, time: number, fromX: number, fromZ: number, dirX: number, dirZ: number): ShoalStage {
  f.stage = SHOAL_STAGE.burst
  f.burstAt = time
  f.fromX = fromX
  f.fromZ = fromZ
  f.dirX = dirX
  f.dirZ = dirZ
  return f.stage
}

/** A shark at (`x`, `z`) heading (`dirX`, `dirZ`) at `time`: every waiting fish within `reach` of it bursts. */
export function scareShoal(x: number, z: number, dirX: number, dirZ: number, time: number, shoal: readonly ShoalFish[] = SHOAL): void {
  for (const f of shoal) {
    if (f.stage === SHOAL_STAGE.under && (x - f.x) ** 2 + (z - f.z) ** 2 <= SHOAL_FLEE.reach ** 2) burst(f, time, x, z, dirX, dirZ)
  }
}

/**
 * Where a shoal fish stands at `time`: still under; set off by a shark (`scareShoal`) or by a neighbour that leapt at least
 * `ripple` ago (`burst`, for good); or, once `waitSeconds` pass with neither, gone (`away`).
 */
export function shoalStep(f: ShoalFish, time: number, shoal: readonly ShoalFish[] = SHOAL): ShoalStage {
  if (f.stage !== SHOAL_STAGE.under) return f.stage
  if (f.joinedAt < 0) f.joinedAt = time
  for (const g of shoal) {
    if (g.stage === SHOAL_STAGE.burst && time - g.burstAt >= SHOAL_FLEE.ripple && (g.x - f.x) ** 2 + (g.z - f.z) ** 2 <= SHOAL_FLEE.neighbour ** 2) {
      return burst(f, time, g.fromX, g.fromZ, g.dirX, g.dirZ)
    }
  }
  if (time - f.joinedAt >= SHOAL_FLEE.waitSeconds) f.stage = SHOAL_STAGE.away
  return f.stage
}

/** The waiting fish nearest (`x`, `z`), or null: a hunting shark's mark. */
export function huntTarget(x: number, z: number, shoal: readonly ShoalFish[] = SHOAL): ShoalFish | null {
  let best: ShoalFish | null = null
  let bestD2 = Infinity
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
 * side of the shark's path by up to `fan` radians, so the shoal bursts in a fan ahead of it. The shark's heading is a unit
 * vector (`Shark` swims on one).
 */
export function fleeHeading(f: ShoalFish): number {
  const side = f.dirX * (f.z - f.fromZ) - f.dirZ * (f.x - f.fromX)
  return Math.atan2(f.dirZ, f.dirX) + SHOAL_FLEE.fan * Math.max(-1, Math.min(1, side / SHOAL_FLEE.fanWidth))
}
