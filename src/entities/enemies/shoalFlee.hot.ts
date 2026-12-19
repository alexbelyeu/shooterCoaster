/**
 * Flees a predator (#1614, level 3): a shoal fish waits under the water till a shark comes within `reach` of it or a neighbour
 * leapt `ripple` s ago, so the burst runs out through the shoal from the shark's side; one no shark reaches is gone unseen.
 * Each shoal wave has its own `Shoal` (`EnemySpawner`, #1921), hunted by the shark that comes with it.
 */
export const SHOAL_FLEE = {
  reach: 110,
  /** A leaping fish sets off the waiting ones this near it, this many seconds after its own leap. */
  neighbour: 140,
  ripple: 0.08,
  /** The fan ahead of the shark: a fish this far to the side of its path (or further) turns the whole `fan` radians out. */
  fan: 0.9,
  fanWidth: 160,
  waitSeconds: 9,
  /** Units a second. */
  huntSpeed: 55,
  /** The flee's first leap rises this much faster than the fish's own leaps (`FlyingFish`'s units, a 60th of a second). */
  leapLift: 1.2,
} as const

/** Under the water (`wait`), leapt (`go`) or gone unseen (`gone`): `EnemyBase`'s `release` answers. */
export type ShoalStage = 'wait' | 'go' | 'gone'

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

export function createShoalFish(x: number, z: number): ShoalFish {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per fish, as it mounts
  return { x, z, stage: 'wait', joinedAt: -1, burstAt: -1, fromX: 0, fromZ: 0, dirX: 0, dirZ: 1 }
}

/** One shoal wave's waiting fish, fresh for every run (`EnemySpawner`): each fish joins as it mounts and leaves as it unmounts. */
export type Shoal = ShoalFish[]

function burst(f: ShoalFish, time: number, fromX: number, fromZ: number, dirX: number, dirZ: number): ShoalStage {
  f.stage = 'go'
  f.burstAt = time
  f.fromX = fromX
  f.fromZ = fromZ
  f.dirX = dirX
  f.dirZ = dirZ
  return f.stage
}

/** A shark at (`x`, `z`) heading (`dirX`, `dirZ`) at `time`: every waiting fish within `reach` of it bursts. */
export function scareShoal(x: number, z: number, dirX: number, dirZ: number, time: number, shoal: readonly ShoalFish[]): void {
  for (const f of shoal) {
    if (f.stage === 'wait' && (x - f.x) ** 2 + (z - f.z) ** 2 <= SHOAL_FLEE.reach ** 2) burst(f, time, x, z, dirX, dirZ)
  }
}

/** Where a shoal fish stands at `time`; a burst or a going is for good. */
export function shoalStep(f: ShoalFish, time: number, shoal: readonly ShoalFish[]): ShoalStage {
  if (f.stage !== 'wait') return f.stage
  if (f.joinedAt < 0) f.joinedAt = time
  for (const g of shoal) {
    if (g.stage === 'go' && time - g.burstAt >= SHOAL_FLEE.ripple && (g.x - f.x) ** 2 + (g.z - f.z) ** 2 <= SHOAL_FLEE.neighbour ** 2) {
      return burst(f, time, g.fromX, g.fromZ, g.dirX, g.dirZ)
    }
  }
  if (time - f.joinedAt >= SHOAL_FLEE.waitSeconds) f.stage = 'gone'
  return f.stage
}

/** A hunting shark's mark. */
export function huntTarget(x: number, z: number, shoal: readonly ShoalFish[]): ShoalFish | null {
  let best: ShoalFish | null = null
  let bestD2 = Infinity
  for (const f of shoal) {
    if (f.stage !== 'wait') continue
    const d2 = (f.x - x) ** 2 + (f.z - z) ** 2
    if (d2 < bestD2) {
      best = f
      bestD2 = d2
    }
  }
  return best
}

/** The heading (`atan2(dz, dx)`) a fleeing fish leaps on: the shark's, turned out to the fish's side by up to `fan`; the shark's heading must be a unit vector. */
export function fleeHeading(f: ShoalFish): number {
  const side = f.dirX * (f.z - f.fromZ) - f.dirZ * (f.x - f.fromX)
  return Math.atan2(f.dirZ, f.dirX) + SHOAL_FLEE.fan * Math.max(-1, Math.min(1, side / SHOAL_FLEE.fanWidth))
}

/** A waiting shoal's shimmer (#1921): it reaches `pad` past its end fish along the line and `wide` to either side of it. */
export const SHOAL_PATCH = { pad: 44, wide: 60 } as const

/** Where a shoal's one shimmer lies: its middle, the line's heading (`atan2(dz, dx)`) and half-sizes; `long` 0 when no fish waits. */
export interface ShoalPatch {
  x: number
  z: number
  angle: number
  long: number
  wide: number
}

export function createShoalPatch(): ShoalPatch {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per shoal shimmer, as it mounts
  return { x: 0, z: 0, angle: 0, long: 0, wide: 0 }
}

/**
 * The shimmer over the fish still waiting at `time`, into `out`: round their middle, along their line to the furthest of them,
 * shrinking away over their last second of waiting.
 */
export function shoalPatch(shoal: readonly ShoalFish[], time: number, out: ShoalPatch): ShoalPatch {
  let n = 0
  let x = 0
  let z = 0
  let left = 0
  for (const f of shoal) {
    if (f.stage !== 'wait' || f.joinedAt < 0) continue
    n++
    x += f.x
    z += f.z
    left = Math.max(left, Math.min(1, SHOAL_FLEE.waitSeconds - (time - f.joinedAt)))
  }
  out.long = 0
  out.wide = 0
  if (n === 0 || left <= 0) return out
  out.x = x / n
  out.z = z / n
  let reach2 = 0
  for (const f of shoal) {
    if (f.stage !== 'wait' || f.joinedAt < 0) continue
    const d2 = (f.x - out.x) ** 2 + (f.z - out.z) ** 2
    if (d2 > reach2) {
      reach2 = d2
      out.angle = Math.atan2(f.z - out.z, f.x - out.x)
    }
  }
  out.long = (Math.sqrt(reach2) + SHOAL_PATCH.pad) * left
  out.wide = SHOAL_PATCH.wide * left
  return out
}
