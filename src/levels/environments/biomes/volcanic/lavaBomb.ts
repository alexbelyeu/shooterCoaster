/**
 * Level 5's lava bombs (#1377, `docs/levels/level5.md`): the crater lobs a bomb on a high arc to land beside the rails
 * ahead of where the rider will be. Shot in the air it airbursts, killing every enemy in its blast; unshot, it lands in a
 * splash of lava. Pure: the arc's ends, the landing spot kept off the rails and the blast test (its bonus is `scoring.ts`
 * `airburstBonus`). `LavaBombs.tsx`
 * flies and draws them.
 */
import type { ArcTable } from '@/track/arcLength'
import { riddenBetween } from '@/track/ridePhysics.hot'
import type { Point3 } from '@/entities/bosses/bossProjectile.hot'
import { trackFrameAt, type TrackIndex } from '../../shared/trackClearance'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'

export const LAVA_BOMB = {
  /** Seconds from the crater to the landing. */
  flightS: 4,
  /** Height of the arc over the straight line from the crater, at its middle. */
  arc: 1100,
  /** It lands this far along the track ahead of where the rider will be as it lands. */
  lead: 220,
  /** And this far to the side of the rails, on the side away from the volcano. */
  side: 90,
  /** No rail sample nearer than this (XZ) to the landing: pushed further out until there is none. */
  clearance: 60,
  /** The shot's hit radius and the core's drawn radius. */
  hitRadius: 30,
  size: 16,
  /** Every enemy this near the bomb as it bursts goes with it: about 3–6 embers of a spiral. */
  blastRadius: 230,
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
