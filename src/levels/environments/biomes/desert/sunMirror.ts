import { PYRAMID_BASE_SIZE, PYRAMID_SHRINK } from '../../landmarkDimensions'
import { PYRAMID_PASSAGE, PYRAMID_PASSAGE_FLOOR, RIDE_FRAME, rideFrameToWorld } from './landmarks'
import { smoothstep } from '@/utils/ease'

/**
 * Level 2's sun mirror (#1362): a bronze mirror on a mast beside the Pyramid's west door, turned away. Shot on the drop,
 * it swings round and throws a shaft of sunlight down the passage, which lights the dark ride gold. Everything here is in
 * the Pyramid's own frame (its group, turned `PYRAMID.yaw`): x along the passage (the west door at `-PASSAGE.half`), y up
 * from its base, +z the rider's right as the car rides in.
 */

/** The passage through tier `PYRAMID_PASSAGE.layer`: its doors at x = ±`half`, its floor and its ceiling. */
export const PASSAGE = {
  half: (PYRAMID_BASE_SIZE * PYRAMID_SHRINK ** PYRAMID_PASSAGE.layer) / 2,
  floor: PYRAMID_PASSAGE_FLOOR,
  ceiling: PYRAMID_PASSAGE_FLOOR + PYRAMID_PASSAGE.height,
  halfWidth: PYRAMID_PASSAGE.width / 2,
} as const

/** The tier below the passage's half width: the mirror stands on its top step, in front of the west face. */
const LEDGE_HALF = (PYRAMID_BASE_SIZE * PYRAMID_SHRINK ** (PYRAMID_PASSAGE.layer - 1)) / 2

/**
 * The mirror: its mast on the ledge's middle, `out` to the rider's right of the door's edge, its disc (`radius`) at the
 * mast's top, level with the lintel so it stands against the stone in view from the drop.
 */
export const SUN_MIRROR = {
  x: -(PASSAGE.half + LEDGE_HALF) / 2,
  z: PASSAGE.halfWidth + 45,
  /** The mast's foot (the ledge) and its height to the disc's centre. */
  foot: PASSAGE.floor,
  mast: 70,
  radius: 24,
  /** The shot's reach round the disc, a little past its rim (the rim's frame counts). */
  hitRadius: 28,
} as const

/** The disc's centre. */
export const MIRROR_CENTRE = { x: SUN_MIRROR.x, y: SUN_MIRROR.foot + SUN_MIRROR.mast, z: SUN_MIRROR.z } as const

/** Its face's heading (radians about y; at 0 it faces -x, at `a` along (-cos a, sin a)): turned away, it faces west at the rider; lit, it faces the doorway's mouth. */
export const MIRROR_AIM = {
  away: 0,
  lit: Math.atan2(-SUN_MIRROR.z, SUN_MIRROR.x + PASSAGE.half),
} as const

/** The beam's timing, in game seconds from the hit: the swing, then the light running down the passage. */
export const BEAM = { swingS: 0.7, reachS: 1.1 } as const

export interface SunBeam {
  /** How far round the mirror has swung, 0 (away) to 1 (lit), with a small overshoot as it settles. */
  swing: number
  /** How far down the passage the shaft has reached, 0 (the door) to 1 (the far door). */
  reach: number
  /** How lit the passage is, 0 (dark, as when it is never hit) to 1. */
  glow: number
}

const DARK: SunBeam = { swing: 0, reach: 0, glow: 0 }

/** The beam `age` game seconds after the hit; a negative age (never hit) is dark. The light starts as the swing lands. */
export function sunBeam(age: number): SunBeam {
  if (age < 0) return DARK
  const u = Math.min(age / BEAM.swingS, 1)
  const swing = 1 - (1 - u) ** 3 + 0.08 * Math.sin(Math.PI * u)
  const reach = smoothstep((age - 0.6 * BEAM.swingS) / BEAM.reachS)
  return { swing, reach, glow: smoothstep((age - 0.6 * BEAM.swingS) / (0.5 * BEAM.reachS)) }
}

/** The mirror can be shot until the car reaches the passage's first dark ramp (the doorway's run in), track parameter `from`. */
export function mirrorOpen(t: number, from: number): boolean {
  return t < from
}

/** A point in the Pyramid's frame in the world, the Pyramid standing at `baseY` (as `Features.tsx` places it). */
export function pyramidToWorld(p: { x: number; y: number; z: number }, baseY: number): { x: number; y: number; z: number } {
  const w = rideFrameToWorld({ x: RIDE_FRAME.pyramidX + p.x, z: p.z })
  return { x: w.x, y: baseY + p.y, z: w.z }
}
