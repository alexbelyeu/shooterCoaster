import type { HeightFunction } from '@/utils/terrainNoise'
import type { Rng } from '@/utils/rng'
import type { TrackIndex } from '@/levels/environments/shared/trackClearance'
import type { Vec3 } from '@/utils/vec3'
import type { ArcTable } from '@/track/arcLength'
import { WATER_Y } from '@/entities/spawning/enemyPlacement'
import { KRAKEN_TENTACLE } from './bossBodies'

/**
 * The Kraken's sizes, surfacing rules and shapes; a tentacle bends in its vertical plane, `u` along `out` (away from the rider), `y` up.
 * Its per-frame motion, pure and allocation-free, is in `krakenMotion.hot.ts`.
 */

/** Surfacing spots: this far from the camera, within `yaw` radians of where it looks (inside the frame on 16:9 and on a phone). */
export const SPOTS = {
  tentacle: { distMin: 550, distMax: 1150, yaw: 0.45, spacing: 170 },
  head: { distMin: 600, distMax: 1150, yaw: 0.45, spacing: 0 },
  /** 2D track clearance (rails and towers) of the base and along the slam. */
  clearance: 45,
  /** In the water: the drawn seabed must be this far under the surface. */
  maxGround: -8,
  /** The ride loops over most of the sea in front of it, so most tries land on it. */
  attempts: 40,
} as const

export interface TentacleFrame {
  /** 0 under water … 1 fully out (slightly past 1 during the eruption). */
  emerge: number
  /** Total bend at the tip, radians from vertical, towards `out`. */
  bend: number
  yaw: number
}

export const SLAM_IMPACT_S = KRAKEN_TENTACLE.windupS + KRAKEN_TENTACLE.strikeS

/** Segment k's base (u, y) and angle from vertical (theta); index `segments` is the tip. */
export interface Chain {
  u: Float32Array
  y: Float32Array
  theta: Float32Array
}

export function createChain(segments = KRAKEN_TENTACLE.segments): Chain {
  return { u: new Float32Array(segments + 1), y: new Float32Array(segments + 1), theta: new Float32Array(segments + 1) }
}

export interface Spot {
  x: number
  z: number
  /** Unit horizontal direction away from the rider: slams fall this way, the sucker side faces back. */
  outX: number
  outZ: number
}

export interface SpotInput {
  index: TrackIndex
  groundFn: HeightFunction
  camera: Vec3
  forwardX: number
  forwardZ: number
  rng: Rng
  kind: 'tentacle' | 'head'
  taken: readonly Spot[]
  avoid: readonly { x: number; z: number; r: number }[]
}

export interface HeadFrame {
  emerge: number
  y: number
}

/**
 * Dragged Under (#1376): the track's `dragUnder` stretch, from where its rails meet the sea, along
 * `dir` (unit, horizontal) for `length`. The grip, the head's lead and the eye's opening are measured along it from the rider.
 */
export interface DragSpan {
  x: number
  z: number
  dirX: number
  dirZ: number
  length: number
}

/**
 * Two tentacles grip the rails `side` either side of where they meet the sea (the second `stagger` further on), timed on
 * how far past it the rider is: up, wrapped over the rails (the arch's top over them, the tip in the sea beyond), held,
 * then hauled under with them.
 */
export const GRIP = {
  side: 110,
  stagger: 80,
  riseFrom: -260,
  riseTo: -140,
  haulFrom: -20,
  haulTo: 160,
  wrap: 3.4,
  haul: 4.2,
} as const

/**
 * The head over the run: its eye `lead` ahead of the rider along the span at `eyeY` (just under the surface, over the
 * rider's eye), the head tipped `tilt` face down, once the rider is within `reach` of the sea's edge; the eye opens `openS` then shuts `shutS`, round and round, while the
 * rider is under.
 */
export const UNDER = { reach: 400, lead: 200, eyeY: -4, tilt: 0.9, openS: 2.6, shutS: 0.4 } as const

/**
 * The track's Dragged Under span (`ArcTable.dragUnder`, from `TrackParams.dragUnder`): from where its rails meet the sea to
 * where they leave it; null when the track has none (the fight runs on the surface).
 */
export function dragSpan(table: ArcTable): DragSpan | null {
  if (!table.dragUnder) return null
  let from = table.dragUnder.from
  while (from < table.count && table.y[from] >= WATER_Y) from++
  let to = from
  while (to + 1 < table.count && table.y[to + 1] < WATER_Y) to++
  if (from >= table.count || to === from) return null
  const dx = table.x[to] - table.x[from]
  const dz = table.z[to] - table.z[from]
  const length = Math.hypot(dx, dz)
  return { x: table.x[from], z: table.z[from], dirX: dx / length, dirZ: dz / length, length }
}
