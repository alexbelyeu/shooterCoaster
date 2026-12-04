import type { ArcTable } from '@/track/arcLength'
import { indexAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import type { RideDrag } from '@/track/rideDrag.hot'

/**
 * Overgrowth (#1415), level 8's special mechanic: creepers grow across the rails ahead of the car, each with a seed-pod
 * knot where it crosses. Shot, the knot cuts the creeper (a bonus outside `maxScore`); missed, the car tears through and
 * is snagged (`SNAG_DRAG`). The seconds of ride the car reaches each knot: three on the valley run in the cut to the
 * temple's west face (14–21 s, before the dark passage), and two in the east valley out of the falls: one on the run to
 * the ravine's jump and one on its landing, before the helix and the boss.
 */
export const CREEPER_SECONDS = [15.2, 17.2, 19.2, 30.9, 33.3] as const

export const OVERGROWTH = {
  /** Seconds of ride ahead of the car a creeper starts to grow, and how long it takes to unroll across the rails. */
  lead: 1.9,
  grow: 0.6,
  /** Seconds a cut creeper takes to whip back into the green from the knot, and a torn one to fall away. */
  whip: 0.4,
  tear: 0.2,
  /** A cut's base points, before the combo multiplier. */
  score: 25,
  /** In eye heights: how far either side of the rails the creeper roots, the knot's height over them, its radius and its hit radius. */
  reach: 6,
  knotUp: 1,
  knotRadius: 1.5,
  hitRadius: 2,
} as const

/** A snag's cost: the car's speed cut by 70% and easing back over 1.4 s (~0.33 s of ride lost), 1.5 s at most a run. */
export const SNAG_DRAG: RideDrag = { seconds: 1.4, depth: 0.7, cap: 1.5 }

/** The bus event a creeper sends as it starts to grow, is cut and snags the car (`'grow'`, `'cut'`, `'snag'`): the e2e hook counts them. */
export const OVERGROWTH_EVENT = 'overgrowth'

/** The creepers' share of the leaderboard's score bound (`scoreLimits.ts`): every one cut. */
export const OVERGROWTH_BONUS = CREEPER_SECONDS.length * OVERGROWTH.score

export interface Creeper {
  /** The track t where it starts to grow (`lead` seconds of ride ahead of the knot) and the knot's own. */
  growT: number
  knotT: number
  /** The knot's world position, over the rails. */
  x: number
  y: number
  z: number
  /** The rail's height under it, and the track's right in plan there (unit). */
  railY: number
  rightX: number
  rightZ: number
}

/** Each creeper on the ride: where the plan (`speeds`) has the car `CREEPER_SECONDS` into the run. */
export function placeCreepers(table: ArcTable, speeds: RideSpeeds, eye: number): Creeper[] {
  const last = CREEPER_SECONDS[CREEPER_SECONDS.length - 1]
  const profile = rideProfile(table, speeds, last + 1)
  const tAt = (s: number) => tAtLoopDistance(table, riddenBetween(profile, 0, s))
  const n = table.count - 1
  return CREEPER_SECONDS.map((second) => {
    const knotT = tAt(second)
    const i = indexAtT(table, knotT)
    const a = (i - 2 + n) % n
    const b = (i + 2) % n
    const fx = table.x[b] - table.x[a]
    const fz = table.z[b] - table.z[a]
    const h = Math.hypot(fx, fz) || 1
    return {
      growT: tAt(second - OVERGROWTH.lead),
      knotT,
      x: table.x[i],
      y: table.y[i] + OVERGROWTH.knotUp * eye,
      z: table.z[i],
      railY: table.y[i],
      rightX: -fz / h,
      rightZ: fx / h,
    }
  })
}

/** What happens to a creeper as the ride's progress moves on from `was` to `t`: it starts to grow, or the car reaches its knot. */
export function creeperCrossing(c: Creeper, was: number, t: number): 'grow' | 'reach' | null {
  if (t <= was) return null
  if (was < c.knotT && t >= c.knotT) return 'reach'
  if (was < c.growT && t >= c.growT) return 'grow'
  return null
}

const smooth = (x: number) => {
  const u = Math.min(Math.max(x, 0), 1)
  return u * u * (3 - 2 * u)
}

/** How far across the rails a creeper has unrolled, 0–1, `s` seconds after it starts to grow. */
export function creeperGrowth(s: number): number {
  return smooth(s / OVERGROWTH.grow)
}

/** The knot's scale at a growth: none until the creeper is halfway across, full by three quarters. */
export function knotScale(growth: number): number {
  return smooth((growth - 0.5) / 0.25)
}

/** The gap opening from the knot out to both roots, 0–1, `s` seconds after it is cut (`whip`) or torn (`tear`). */
export function creeperGap(s: number, torn: boolean): number {
  return smooth(s / (torn ? OVERGROWTH.tear : OVERGROWTH.whip))
}

/**
 * A point on the creeper at `u` (0 its left root, 1 its right, 0.5 the knot), `out` its world position: an arch from the
 * ground either side up over the rails, through the knot. `groundL` / `groundR`: the ground's height at each root.
 */
export function creeperPoint(c: Creeper, u: number, reach: number, groundL: number, groundR: number, out: { x: number; y: number; z: number }) {
  const across = (2 * u - 1) * reach
  const base = groundL + (groundR - groundL) * u
  const mid = (groundL + groundR) / 2
  out.x = c.x + c.rightX * across
  out.z = c.z + c.rightZ * across
  out.y = base + (c.y - mid) * Math.sin(Math.PI * u)
  return out
}
