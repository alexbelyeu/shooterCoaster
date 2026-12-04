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
  /** In the air at once, at most: launches are 2 s or more apart. */
  pool: 2,
} as const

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
 * Where a bomb lands for the track point at arc `distance`: `side` out from the rails on the side away from the volcano,
 * pushed out until no rail sample is within `clearance`, on the ground or the cone's flank, whichever is higher.
 */
export function bombLanding(table: ArcTable, index: TrackIndex, distance: number, ground: (x: number, z: number) => number, baseY: number): Point3 {
  const f = trackFrameAt(table, distance)
  // The horizontal normal pointing away from the volcano's axis.
  let nx = -f.tz
  let nz = f.tx
  if (nx * (f.x - VOLCANO_SITE.x) + nz * (f.z - VOLCANO_SITE.z) < 0) {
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
