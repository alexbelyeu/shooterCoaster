/**
 * Level 3's Maelstrom (#1378), pure: the whirlpool that opens in the sea as the car rolls through the sea arch and is
 * full by the second lift's crest, where the Kraken rises out of its eye. Where it sits and how far open it is run on
 * ride distance (like the whale's breach), so it plays the same every run and in `npm run clip`; what floats in it
 * spirals in toward the eye (`spiralAt`) and is swallowed there.
 */
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'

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
 * The funnel: `radius` across the rim when full (from `openRadius` of it as it starts), sunk `depth` at the eye (to just
 * above the lagoon's floor, 40 down there, which would otherwise hide its lower wall), its wall `(1 - r / radius) ^ profile`
 * down (steep at the eye, flat at the rim, the way a whirlpool's surface falls). The sea is cut away inside `hole` of the
 * rim, where the wall is still at the surface. Spray stands `spray` high round the rim, so it reads from the seat at a
 * grazing angle (#1563). Once the Kraken has risen out of the eye, the eye fills round it over `fillSeconds` to `filled`
 * deep (the tentacle's base), a broad shallow whirlpool for the fight.
 */
export const FUNNEL = { radius: 150, openRadius: 0.35, depth: 36, profile: 2, hole: 0.9, spray: 14, filled: 14, fillSeconds: 1.5 } as const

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
  const u = Math.min(1, Math.max(0, (ridden - site.from) / (site.full - site.from)))
  return u * u * (3 - 2 * u)
}

export function funnelRadius(open: number): number {
  return open <= 0 ? 0 : FUNNEL.radius * (FUNNEL.openRadius + (1 - FUNNEL.openRadius) * open)
}

/** How deep the eye is, `open` of the way open and `fill` of the way filled after the Kraken's rise. */
export function funnelDepth(open: number, fill: number): number {
  return open * (FUNNEL.depth + (FUNNEL.filled - FUNNEL.depth) * fill)
}

/** The water's height `r` from the eye of a funnel `radius` across and `depth` deep (0 outside it). */
export function funnelY(r: number, radius: number, depth: number): number {
  if (r >= radius || radius <= 0) return 0
  return -depth * Math.pow(1 - r / radius, FUNNEL.profile)
}

/**
 * The wall's rise outward, dy/dr, at `r` (positive: it climbs from the eye to the rim). Its upward normal is
 * `(-slope * outward, 1)`, leaning in toward the eye, which `Maelstrom.tsx`'s vertex shader lights it by.
 */
export function funnelSlope(r: number, radius: number, depth: number): number {
  if (r >= radius || radius <= 0) return 0
  return ((depth * FUNNEL.profile) / radius) * Math.pow(1 - r / radius, FUNNEL.profile - 1)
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
  const s = Math.min(1, Math.max(0, t / T))
  const k = 1 - SPIRAL.fall
  out.s = s
  out.r = r0 * Math.pow(1 - s, SPIRAL.fall)
  out.angle = angle0 + ((SPIRAL.turn * T) / (r0 * k)) * (1 - Math.pow(1 - s, k))
  return out
}
