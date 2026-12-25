/**
 * Level 3's Maelstrom (#1378), pure: the whirlpool that opens in the sea as the car rolls through the sea arch and is
 * full by the second lift's crest, where the Kraken rises out of its eye. Where it sits and how far open it is run on
 * ride distance (like the whale's breach), so it plays the same every run and in `npm run clip`; what floats in it
 * spirals in toward the eye (`spiralAt`) and is swallowed there.
 */
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { clamp01, smoothstep } from '@/utils/ease'

/**
 * A whirlpool that opens in the sea mid-run (Ocean's Maelstrom, #1378): its eye at (`x`, `z`), off the rails, starting to
 * open at `openSeconds` and full at `fullSeconds` (level seconds at the ride's own pace), open to the end of the run; the
 * Kraken's first tentacle rises out of its eye. Its shape is `FUNNEL`.
 */
export interface MaelstromSpec {
  x: number
  z: number
  openSeconds: number
  fullSeconds: number
}

/**
 * The funnel: `radius` wide when full (from `openRadius` of it as it starts), sunk `depth` at the eye (to just above the
 * lagoon's floor, 40 down there, which would otherwise hide its lower wall). The sea starts to bend `reach` radii out, so
 * it has no rim (#2649): `(1 - r / (reach * radius)) ^ profile` of the depth down, flat out there and steep at the eye.
 * The sea is cut away inside `hole` of the radius and fades in over the funnel's flat skirt (`HOLE_FADE`), which rides
 * the same swell `sink` lower, so the two never cross. While the Kraken's arm stands in the eye it is `filled` deep (the
 * arm's base), `fillSeconds` to fill and to fall open again.
 */
export const FUNNEL = { radius: 150, openRadius: 0.35, depth: 35, sink: 1.5, reach: 1.5, profile: 3, hole: 0.8, filled: 13, fillSeconds: 1.5 } as const

/**
 * A floater's spiral: it crosses from `pull` (in rims) to the eye in `seconds` at the edge of the pull, sooner from
 * nearer in (`seconds` × √(r / pull)), its radius falling as `(1 - s) ^ fall` of the way (slow at first, fast at the
 * eye) and turning at `turn` units a second round it, anticlockwise from above. Past `pull` the sea doesn't take it.
 */
export const SPIRAL = { pull: 4.5, seconds: 12, fall: 0.6, turn: 55 } as const

export interface MaelstromSite {
  x: number
  z: number
  /** Ridden distance where it starts to open, and where it is full. */
  from: number
  full: number
}

/** The funnel's centre (the level's) and the ridden distances (`distanceAtT`) of its opening, at the ride's own pace. */
export function maelstromSite(table: ArcTable, speeds: RideSpeeds, spec: MaelstromSpec): MaelstromSite {
  const profile = rideProfile(table, speeds, spec.fullSeconds)
  return {
    x: spec.x,
    z: spec.z,
    from: riddenBetween(profile, 0, spec.openSeconds),
    full: riddenBetween(profile, 0, spec.fullSeconds),
  }
}

/** How far open (0 shut, 1 full) at ridden distance `ridden`: eased in, and it stays open to the end of the run. */
export function maelstromOpen(site: MaelstromSite, ridden: number): number {
  return smoothstep((ridden - site.from) / (site.full - site.from))
}

export function funnelRadius(open: number): number {
  return open <= 0 ? 0 : FUNNEL.radius * (FUNNEL.openRadius + (1 - FUNNEL.openRadius) * open)
}

/** How deep the eye is, `open` of the way open and `fill` of the way filled after the Kraken's rise. */
export function funnelDepth(open: number, fill: number): number {
  return open * (FUNNEL.depth + (FUNNEL.filled - FUNNEL.depth) * fill)
}

/** The water's height `r` from the eye of a funnel `radius` wide and `depth` deep (0 past its reach). */
export function funnelY(r: number, radius: number, depth: number): number {
  const reach = radius * FUNNEL.reach
  if (r >= reach) return 0
  return -depth * Math.pow(1 - r / reach, FUNNEL.profile)
}

/**
 * The wall's rise outward, dy/dr, at `r` (positive: it climbs from the eye to the open sea). Its upward normal is
 * `(-slope * outward, 1)`, leaning in toward the eye, which `Maelstrom.tsx`'s vertex shader lights it by.
 */
export function funnelSlope(r: number, radius: number, depth: number): number {
  const reach = radius * FUNNEL.reach
  if (r >= reach) return 0
  return ((depth * FUNNEL.profile) / reach) * Math.pow(1 - r / reach, FUNNEL.profile - 1)
}

export interface SpiralPoint {
  r: number
  angle: number
  /** 0 when it starts, 1 at the eye: swallowed. */
  s: number
}

/** Whether a funnel `radius` across (as open as it is now) takes a floater `r` from its eye: within `pull` rims of it. */
export function inPull(r: number, radius: number): boolean {
  return radius > 0 && r <= SPIRAL.pull * radius
}

/** Seconds a floater `r0` from the eye takes to reach it, or Infinity when it is past the pull. */
export function spiralSeconds(r0: number): number {
  const pull = SPIRAL.pull * FUNNEL.radius
  return r0 > pull ? Infinity : SPIRAL.seconds * Math.sqrt(Math.max(r0, 1) / pull)
}

/**
 * A floater that started `r0` from the eye at `angle0`, `t` seconds on: radius `r0 (1 - s)^fall` at `s = t / T`, and the
 * angle that turning at `turn` units a second gives along it (closed form: the integral of turn / r).
 */
export function spiralAt(r0: number, angle0: number, t: number, out: SpiralPoint): SpiralPoint {
  const T = spiralSeconds(r0)
  const s = clamp01(t / T)
  const k = 1 - SPIRAL.fall
  out.s = s
  out.r = r0 * Math.pow(1 - s, SPIRAL.fall)
  out.angle = angle0 + ((SPIRAL.turn * T) / (r0 * k)) * (1 - Math.pow(1 - s, k))
  return out
}
