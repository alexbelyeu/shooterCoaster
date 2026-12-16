/**
 * Level 5's lava bombs (#1377, `docs/levels/level5.md`): the crater lobs a bomb on a high arc into the thickest knot of
 * enemies ahead of the rider, where it slows and hangs, then drops to land beside the rails. Shot in the air it airbursts,
 * killing every enemy in its blast; unshot, it lands in a splash of lava. Pure: the aim, the flight, the landing spot kept
 * off the rails and the blast test (its bonus is `scoring.ts` `airburstBonus`). `LavaBombs.tsx` flies and draws them.
 */
import type { ArcTable } from '@/track/arcLength'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { lobAt, type Point3 } from '@/entities/bosses/bossProjectile.hot'
import { trackFrameAt, type TrackIndex } from '../../shared/trackClearance'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'

export const LAVA_BOMB = {
  /** Seconds from the crater to the landing. */
  flightS: 4,
  /** The share of the flight spent climbing to its aim point, slowing into it (the hang a player shoots it in); then it drops. */
  rise: 0.65,
  /** Height of the climb's arc over the straight line from the crater to the aim point, at its middle. */
  arc: 1100,
  /** With no knot of enemies to aim at, it hangs this high over its landing. */
  hang: 260,
  /** The aim: the most enemies within `aimRadius` of one of them, at least `aimMin`, no further than `aimRange` from the rider. */
  aimRadius: 280,
  aimMin: 3,
  aimRange: 1600,
  /** With no aim, it lands this far along the track ahead of where the rider will be as it lands. */
  lead: 220,
  /** And this far to the side of the rails, on the side away from the volcano. */
  side: 90,
  /** No rail sample nearer than this (XZ) to the landing: pushed further out until there is none. */
  clearance: 60,
  /** The shot's hit radius and the core's drawn radius: 60 reads among the lift's embers at their ~1000 range (26 was a speck). */
  hitRadius: 60,
  size: 60,
  /** Every enemy this near the bomb as it bursts goes with it: about 3–6 embers of a spiral. */
  blastRadius: 280,
  /** In the air at once, at most: launches are 2 s or more apart, and a caught one stays up `DRAKE_CATCH.seconds`. */
  pool: 3,
} as const

/**
 * A level's lava bombs (#1377, its `mechanics.lavaBombs`): the crater throws one at each of `at`'s level seconds (whole
 * seconds, the stored timer's), to land beside the rails ahead of the rider. `caught` (#1387): those of `at` a drake swoops
 * on at its hang and carries, to fling at the car unless shot (`DRAKE_CATCH`).
 */
export interface LavaBombSpec {
  at: readonly number[]
  caught?: readonly number[]
}

/**
 * Drakes catch the bombs (#1387): a drake swoops on a bomb (`LavaBombSpec.caught`) as it slows into its hang,
 * takes it in its claws and carries it on a pass to beside the track ahead, then flings it at the car: it bursts short of
 * the rails, a jolt and the combo lost. Shoot the drake on the way and the bomb falls from its claws, bursting where it
 * lands ("Dropped it!", the airburst's bonus); shoot the bomb and both go.
 */
export const DRAKE_CATCH = {
  /** A caught bomb hangs this much higher over its knot of enemies, so the drake's swoop ends over them, not among them. */
  over: 150,
  /** The swoop's dip under the straight line to the catch (it dives, then flattens into it). */
  swoop: -180,
  /** The bomb hangs this far under the drake's middle, in its claws. */
  claw: 55,
  /** Drawn smaller in the claws than flying (`LAVA_BOMB.size`). */
  carriedSize: 42,
  /** Seconds of the pass from the catch to where it flings, and its rise over the straight line. */
  carryS: 2.8,
  carryArc: 140,
  /** The fling starts this high over its landing and this far further out from the rails. */
  flingHeight: 260,
  flingBack: 320,
  /** Seconds from the fling to the burst short of the rails, and the jolt it lands with (the eruption's is 0.5). */
  flingS: 1,
  flingTrauma: 0.45,
  /** A dropped bomb falls under this gravity from where the drake was shot, keeping its carried speed, and bursts this high over the ground. */
  gravity: 700,
  burstAbove: 40,
  /** It bursts by then even with nothing under it. */
  maxFallS: 3,
  /** After the fling the drake climbs away along its pass and is gone. */
  leaveSpeed: 420,
  leaveClimb: 260,
  leaveS: 2.5,
  /** A drake can still go for its bomb until this share of the climb: later, it can't reach it. */
  claimBy: 0.8,
  /** A drake further than this from the rider is not sent for a bomb. */
  claimRange: 2600,
} as const

/** Seconds a caught bomb is up from its throw to the fling's burst. */
export const CAUGHT_FLIGHT_S = LAVA_BOMB.flightS * LAVA_BOMB.rise + DRAKE_CATCH.carryS + DRAKE_CATCH.flingS

/** The crater's mouth, where every bomb leaves from, with the volcano's base at `baseY`. */
export function craterMouth(baseY: number): Point3 {
  return { x: VOLCANO_SITE.x, y: baseY + VOLCANO.height, z: VOLCANO_SITE.z }
}

/** The cone's surface over (x, z) above its base, or 0 off the cone (its crater reads as the rim's height). */
export function coneSurfaceY(x: number, z: number): number {
  const d = Math.hypot(x - VOLCANO_SITE.x, z - VOLCANO_SITE.z)
  const f = (VOLCANO.baseRadius - d) / (VOLCANO.baseRadius - VOLCANO.topRadius)
  return VOLCANO.height * Math.min(1, Math.max(0, f))
}

/**
 * Where a bomb thrown now aims: the centroid of the most `points` (the live enemies ahead) within `aimRadius` of one of them,
 * the knot nearest `from` (the rider) on a tie. Returns how many that is, `out` untouched when it is under `aimMin`.
 */
export function aimAt(points: readonly Point3[], from: Point3, out: Point3): number {
  const r2 = LAVA_BOMB.aimRadius * LAVA_BOMB.aimRadius
  let best = -1
  let bestN = 0
  let bestD = Infinity
  for (let i = 0; i < points.length; i++) {
    let n = 0
    for (const q of points) if (dist2(points[i], q) <= r2) n++
    const d = dist2(points[i], from)
    if (n > bestN || (n === bestN && d < bestD)) {
      best = i
      bestN = n
      bestD = d
    }
  }
  if (bestN < LAVA_BOMB.aimMin) return bestN
  out.x = out.y = out.z = 0
  for (const q of points) {
    if (dist2(points[best], q) > r2) continue
    out.x += q.x / bestN
    out.y += q.y / bestN
    out.z += q.z / bestN
  }
  return bestN
}

function dist2(a: Point3, b: Point3): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2
}

/**
 * The bomb at `s` of its flight (0 at the crater, 1 landed): it climbs from `crater` on an arc into `aim`, slowing into it
 * (a cubic ease out, so it hangs among the enemies there), then drops from there to `to`, gathering speed.
 */
export function bombAt(out: Point3, crater: Point3, aim: Point3, to: Point3, s: number): Point3 {
  if (s < LAVA_BOMB.rise) return lobAt(out, crater, aim, 1 - (1 - s / LAVA_BOMB.rise) ** 3, LAVA_BOMB.arc)
  const u = (s - LAVA_BOMB.rise) / (1 - LAVA_BOMB.rise)
  return lobAt(out, aim, to, u * u, 0)
}

/** The arc distance of the track sample nearest (XZ) to `p` between `from` and `to`: where a bomb aimed over `p` lands beside. */
export function nearestDistance(table: ArcTable, p: Point3, from: number, to: number): number {
  let best = from
  let bestD = Infinity
  for (let i = 0; i < table.count; i++) {
    if (table.s[i] < from || table.s[i] > to) continue
    const d = (table.x[i] - p.x) ** 2 + (table.z[i] - p.z) ** 2
    if (d < bestD) {
      bestD = d
      best = table.s[i]
    }
  }
  return best
}

/** Arc distance of the rider as a bomb thrown now, at level second `at`, lands `lead` ahead of it: on the ride's profile. */
export function landingDistance(profile: Float64Array, riderDistance: number, at: number): number {
  return riderDistance + riddenBetween(profile, at, at + LAVA_BOMB.flightS) + LAVA_BOMB.lead
}

const CLEARANCE_STEPS = 12

/**
 * Where a bomb lands for the track point at arc `distance`: `side` out from the rails on the side away from the volcano
 * (or on `toward`'s side: a drake's fling lands on the side it comes from), pushed out until no rail sample is within
 * `clearance`, on the ground or the cone's flank, whichever is higher.
 */
export function bombLanding(table: ArcTable, index: TrackIndex, distance: number, ground: (x: number, z: number) => number, baseY: number, toward?: Point3): Point3 {
  const f = trackFrameAt(table, distance)
  // The horizontal normal pointing away from the volcano's axis, or toward `toward`.
  let nx = -f.tz
  let nz = f.tx
  const ax = toward ? toward.x - f.x : f.x - VOLCANO_SITE.x
  const az = toward ? toward.z - f.z : f.z - VOLCANO_SITE.z
  if (nx * ax + nz * az < 0) {
    nx = -nx
    nz = -nz
  }
  let out: number = LAVA_BOMB.side
  for (let i = 0; i < CLEARANCE_STEPS && index.near(f.x + nx * out, f.z + nz * out, LAVA_BOMB.clearance); i++) out += LAVA_BOMB.clearance / 2
  const x = f.x + nx * out
  const z = f.z + nz * out
  return { x, y: Math.max(ground(x, z), baseY + coneSurfaceY(x, z)), z }
}

/** Whether an enemy at `p` is inside the blast of a bomb bursting at `at`. */
export function inBlast(at: Point3, p: Point3): boolean {
  const dx = p.x - at.x
  const dy = p.y - at.y
  const dz = p.z - at.z
  return dx * dx + dy * dy + dz * dz <= LAVA_BOMB.blastRadius * LAVA_BOMB.blastRadius
}

export function airburstLabel(kills: number): string {
  return `Airburst ×${kills}!`
}

export function droppedLabel(kills: number): string {
  return `Dropped it! ×${kills}`
}

function smooth(u: number): number {
  const v = Math.min(1, Math.max(0, u))
  return v * v * (3 - 2 * v)
}

/** The drake at `u` of its swoop (0 where it left its circle, 1 at the catch, `to`: over the bomb's hang by `claw`). */
export function swoopAt(out: Point3, from: Point3, to: Point3, u: number): Point3 {
  return lobAt(out, from, to, smooth(u), DRAKE_CATCH.swoop)
}

/** The drake at `u` of its pass with the bomb, from the catch to where it flings it. */
export function carryAt(out: Point3, from: Point3, to: Point3, u: number): Point3 {
  return lobAt(out, from, to, smooth(u), DRAKE_CATCH.carryArc)
}

/** The bomb in the claws of a drake at `drake`. */
export function clawPoint(out: Point3, drake: Point3): Point3 {
  out.x = drake.x
  out.y = drake.y - DRAKE_CATCH.claw
  out.z = drake.z
  return out
}

/**
 * Where the drake flings from, for a fling landing at `landing` beside the track point at arc `distance`: further out from
 * the rails along the same line, and up. The fling comes straight in at the rails and stops short of them.
 */
export function flingStart(table: ArcTable, distance: number, landing: Point3): Point3 {
  const f = trackFrameAt(table, distance)
  const dx = landing.x - f.x
  const dz = landing.z - f.z
  const d = Math.hypot(dx, dz) || 1
  return { x: landing.x + (dx / d) * DRAKE_CATCH.flingBack, y: landing.y + DRAKE_CATCH.flingHeight, z: landing.z + (dz / d) * DRAKE_CATCH.flingBack }
}

/** The flung bomb at `u` of its fling, from the claws at `from` to `to`, gathering speed. */
export function flingAt(out: Point3, from: Point3, to: Point3, u: number): Point3 {
  return lobAt(out, from, to, u * u, 0)
}

/** A dropped bomb `t` seconds after its drake was shot at `from`, moving at `vel`: it keeps its speed and falls. */
export function dropAt(out: Point3, from: Point3, vel: Point3, t: number): Point3 {
  out.x = from.x + vel.x * t
  out.y = from.y + vel.y * t - 0.5 * DRAKE_CATCH.gravity * t * t
  out.z = from.z + vel.z * t
  return out
}

/** Whether a dropped bomb at height `y`, `t` seconds into its fall over ground at `groundY`, bursts now. */
export function dropBursts(y: number, groundY: number, t: number): boolean {
  return y <= groundY + DRAKE_CATCH.burstAbove || t >= DRAKE_CATCH.maxFallS
}

/** The drake `t` seconds after its fling from `from`, leaving along the horizontal heading (`dx`, `dz`) and climbing. */
export function leaveAt(out: Point3, from: Point3, dx: number, dz: number, t: number): Point3 {
  out.x = from.x + dx * DRAKE_CATCH.leaveSpeed * t
  out.y = from.y + DRAKE_CATCH.leaveClimb * t
  out.z = from.z + dz * DRAKE_CATCH.leaveSpeed * t
  return out
}
