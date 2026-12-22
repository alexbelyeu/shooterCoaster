/**
 * The Medusa of the Starr: her sizes, timings, snake slots and arm rig, root-local (the origin at the star's hub, +z out of
 * the star towards the hall (the rider), y up). Her per-frame motion, built on these, is in `medusaMotion.hot.ts`.
 */

import { STAR, toWorld } from '@/levels/environments/biomes/gym/blockout'
import { GYM_SCALE } from '@/levels/environments/biomes/gym/scale'
import { MEDUSA_SIZE, norm } from './bossBodies'

export type V3 = readonly [number, number, number]

/** The star's front at its hub (world): her root's origin before she rises out. */
export const MEDUSA_HUB: V3 = (() => {
  const c = toWorld(STAR.centre)
  const proud = STAR.depth * GYM_SCALE + 2
  return [c.x + STAR.facing.x * proud, c.y, c.z + STAR.facing.z * proud]
})()

/** How far she turns her head and shoulders towards the rider, either way (radians). */
export const MEDUSA_MAX_YAW = 0.35

export const MEDUSA_BODY = {
  /**
   * Out from the star's front to her root at full rise. With `MEDUSA_RISE.leanOut` it keeps her bust off the ride's
   * last stretch, which turns round in the pit in front of her (`gymTrack.test.ts` checks the clearance).
   */
  out: 35,
  /** Head centre (its sphere is about 80 across, the curls reach ~140 out). */
  head: [0, 40, 0] as V3,
} as const

export const MEDUSA_RISE = {
  riseS: 1.6,
  /** Where she starts, inside the hub: down and back into the wall, and small. */
  from: [0, -110, -170] as V3,
  fromScale: 0.3,
  /** The second phase: this much further out, pitched this far forwards. */
  leanOut: 25,
  leanPitch: 0.16,
  leanS: 0.8,
  /**
   * The last phase, the crown snake alone: she draws back from her lean and ducks this far down into the star, so the
   * snake on her crown stands in the rider's view as the car runs at her face (#856; `gymTrack.test.ts` holds it there).
   */
  duck: 50,
} as const

export interface Ellipsoid {
  at: V3
  radii: V3
}

/** Her bust's solid shapes, root-local: `MEDUSA_BODY_GEO` draws the first three, the last bounds her curls. */
export const MEDUSA_BUST = {
  shoulders: { at: [0, -100, -5], radii: [138, 46, 62] },
  gown: { at: [0, -150, 0], radii: [132, 72, 68] },
  head: { at: [0, 40, 0], radii: [66, 80, 68] },
  curls: { at: [0, 54, -12], radii: [113, 117, 105] },
} as const satisfies Record<string, Ellipsoid>

/**
 * The smallest of `p`'s (root-local) distances from each bust shape grown by `margin`, in units of that shape's
 * radii: under 1 is inside one.
 */
export function bustClearance(p: V3, margin: number): number {
  let min = Infinity
  for (const { at, radii } of Object.values(MEDUSA_BUST)) {
    const d = Math.hypot((p[0] - at[0]) / (radii[0] + margin), (p[1] - at[1]) / (radii[1] + margin), (p[2] - at[2]) / (radii[2] + margin))
    if (d < min) min = d
  }
  return min
}

/**
 * Her fall (#2326), in seconds from her last snake: her own stone takes her from the crown down, she cracks, then falls
 * apart. The run ends 1.9 s after the kill, so she is in pieces well before it.
 */
export const MEDUSA_DEFEAT = {
  stoneS: 0.4,
  breakS: 0.8,
  goneS: 2.6,
  /** Where the stone starts and her snakes' light hangs, root-local: over her brow, in front of her curls. */
  crown: [0, 190, 90] as V3,
  /** World units from the crown past her furthest hand. */
  reach: 1500,
} as const

/** Her chalk bursts as she breaks, at these heights up her local frame. One explosion slot each. */
export const MEDUSA_DEFEAT_BURST_YS: readonly number[] = [40, -60, 140]

export const SNAKE = {
  segments: 8,
  /** Seconds a snake takes to uncoil out of the curls when its phase begins. */
  emergeS: 0.6,
  /** A destroyed snake's stub: this much of its length, curled back into the hair. */
  stub: 0.22,
  /** Of its length: how far the head rears up over its root, sways sideways, rears back before a strike and reaches in one. */
  rear: 0.42,
  sway: 0.16,
  windup: 0.3,
  reach: 1.25,
  swayHz: 1.3,
  /** One strike cycle in fractions of its period: coiled and swaying, rearing back, the strike, held out, recoiling. */
  windupAt: 0.5,
  strikeAt: 0.72,
  holdAt: 0.8,
  recoilAt: 0.88,
} as const

/**
 * On an upright phone (`isNarrow`) her open snakes lean into the rider's view: she stands wider than it at the finale, and
 * a stage's last snake would hang past its edge until the run ends (#2315).
 */
export const SNAKE_LEAN = {
  /** A head further off the middle of the view than this (NDC, 1 its edge) leans in to it. */
  within: 0.6,
  /** The furthest a head leans, of its snake's length. */
  most: 2.1,
  /** The share of the way to the eye it comes for each NDC leant, so it passes in front of her face. */
  forward: 0.25,
  /** Seconds it takes to follow the view. */
  tau: 0.15,
} as const

/** Her root's pose against the hub (her units, as `Medusa.tsx` places it): `bodyPlacement`'s offset, scale and pitch, and her turn. */
export interface RootPose {
  y: number
  z: number
  scale: number
  pitch: number
  yaw: number
}

/** The wall the Starr stands on, as z in the hub's frame (her units): the hub is the star's front, its depth behind. */
const WALL_Z = -(STAR.depth * GYM_SCALE + 2) / MEDUSA_SIZE

/**
 * Her arms (#952): two bones from each shoulder (root-local, x by side), solved every frame so her hands stay pinned to
 * the wall beside her while she turns, leans out and ducks. Her hands come out of the hub at her sides as she rises,
 * plant on the wall.
 */
export const MEDUSA_ARM = {
  shoulder: [122, -96, -4] as V3,
  upper: 98,
  fore: 88,
  /** Each bone's radius at its root; it tapers to `0.75×`. */
  upperRadius: 28,
  foreRadius: 21,
  /** Where her wrists pin her hands to the wall, in the hub's frame (x by side), the palm's half thickness off it. */
  grip: [212, -62, WALL_Z + 6] as V3,
  /** Her wrists before they plant, root-local (x by side): low at her sides. */
  rest: [168, -200, 40] as V3,
  /** The way her elbows bend, root-local (x by side): out and back towards the wall. */
  pole: [0.8, 0.5, -0.6] as V3,
  /** Seconds into her rise when her hands reach for the wall, and how long they take to plant. */
  plantAt: 0.8,
  plantS: 0.6,
} as const

/** Her hands' back before they plant (root-local): towards the rider, the fingers hanging. */
export const MEDUSA_REST_BACK: V3 = norm(0, 0.4, 1)

/**
 * Her stare (#1395), in seconds from when it begins and world units out from the hub: her eyes open, then the stone
 * spreads out from her through the hall, over the rails ahead and the car, until both its snakes are shot (#1752); then
 * it cracks off, out from her the same way. Grey creeps in from the screen's edges once it holds the rider.
 */
export const MEDUSA_GAZE = {
  label: "Don't Look!",
  /** Her eyes opening before the stone sets off. */
  openS: 0.7,
  /** Seconds for the stone to reach `reach`, the far side of the hall (the car is about halfway). */
  spreadS: 4,
  reach: 60 * GYM_SCALE,
  /** Seconds for the stone to crack off out to `reach` once both its snakes are shot. */
  breakS: 1.6,
  /** How far past the rider the stone is before the screen's edges are all the grey they get. */
  edgeRamp: 6 * GYM_SCALE,
} as const
