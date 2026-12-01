import type { HeightFunction } from '@/utils/terrainNoise'
import type { Rng } from '@/utils/rng'
import type { TrackIndex } from '@/levels/environments/shared/trackClearance'
import type { Vec3 } from '@/utils/vec3'
import { KRAKEN_HEAD, KRAKEN_TENTACLE } from './bossBodies'

export { KRAKEN_HEAD, KRAKEN_TENTACLE }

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
