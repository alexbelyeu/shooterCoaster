import type { PartingTimes } from '@/levels/environments/shared/partingTimes'
import { smoothstep } from '@/utils/ease'
import { JUMP_GAP } from './config'

// The clouds part (#1400), pure: level 9's mid-run twist (`mechanics.cloudParting`, timed by `shared/partingTimes.ts`).
// As the car lands the jump gap the wind tears the cloud sea open under the jump isles; the hole races outward and keeps widening until, by the corkscrew, every island the rest of the
// run passes hangs over the drop. The cloud shader (`cloudSea.ts`) cuts it by `holeEdge`, the world below shows through
// it (`GroundBelow.tsx`), and the test hook reports its radius.

export const PARTING = {
  /** Where it tears: under the gap between the jump isles. */
  x: JUMP_GAP.x,
  z: JUMP_GAP.z,
  /** Its mean radius once fully open: wide enough that the rest of the ride, the Roc's rise ahead included, is over it. */
  radius: 3300,
  /** The race outward: radius = full × (1 − (1 − p)^ease), p from the landing to the corkscrew. */
  ease: 3,
} as const

/**
 * The torn edge: harmonics of the angle round the centre, [frequency, share of the radius, phase]. Their shares sum to
 * 0.145, so the edge stays between 0.855 and 1.145 of the radius: a closed ring, ragged but never pinched shut. The
 * shader adds a finer tear on top, by noise, within `EDGE_FRAY` of the radius.
 */
export const EDGE: readonly (readonly [number, number, number])[] = [
  [3, 0.05, 0.4],
  [5, 0.04, 2.1],
  [8, 0.025, 4.0],
  [13, 0.018, 1.2],
  [21, 0.012, 5.3],
]
export const EDGE_FRAY = 0.03

/** The edge's radius at `angle` (radians, `atan2(dz, dx)` from the centre) for a hole of mean radius `radius`. */
export function holeEdge(radius: number, angle: number): number {
  let k = 1
  for (const [f, share, phase] of EDGE) k += share * Math.cos(f * angle + phase)
  return radius * k
}

/** Whether (x, z) is inside a hole of mean radius `radius`. */
export function inHole(radius: number, x: number, z: number): boolean {
  const dx = x - PARTING.x
  const dz = z - PARTING.z
  return radius > 0 && Math.hypot(dx, dz) < holeEdge(radius, Math.atan2(dz, dx))
}

/** The hole's mean radius with the car at track parameter `t`: 0 before the landing, full from the corkscrew on. */
export function holeRadius(times: PartingTimes, t: number): number {
  if (t <= times.tear) return 0
  const p = Math.min(1, (t - times.tear) / (times.full - times.tear))
  return PARTING.radius * (1 - (1 - p) ** PARTING.ease)
}

/** The ride's track parameter from the Kite Fortress's arrival to the sun fully out behind him (#2622). */
export const SUN_BREAK = { from: 0.768, to: 0.8 } as const

/** How far the sun has broken out (`DUSK`) with the car at `t`. */
export const sunBreak = (t: number) => smoothstep((t - SUN_BREAK.from) / (SUN_BREAK.to - SUN_BREAK.from))

/**
 * Whether the tear plays (its roar and camera shake) this frame: only as the hole opens during play, from shut last frame
 * to still growing now. A run that starts with it already open (Boss Rush's level 9 stage, ≈35 s in) or a frame outside
 * play opens it silently.
 */
export function tearsNow(lastRadius: number, radius: number, playing: boolean): boolean {
  return playing && lastRadius === 0 && radius > 0 && radius < PARTING.radius
}
