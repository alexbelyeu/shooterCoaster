import type { ArcTable } from '@/track/arcLength'
import type { TrackParams } from '@/types/level'
import { JUMP_GAP } from './config'

// The clouds part (#1400), pure: level 9's mid-run twist. As the car lands the jump gap the wind tears the cloud sea open
// under the jump isles; the hole races outward and keeps widening until, by the corkscrew, every island the rest of the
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

/** When it tears and when it is full, as the ride's track parameter (`rideProgress`). */
export interface PartingTimes {
  /** The jump gap's landing. */
  tear: number
  /** The corkscrew's middle: the first storyboard beat after the landing. */
  full: number
}

/** The track parameter where the ride has covered `share` of its lap's arc length (mechanics and beats are placed so). */
function tAtShare(table: ArcTable, share: number): number {
  const s = share * table.length
  let lo = 0
  let hi = table.count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (table.s[mid] < s) lo = mid
    else hi = mid
  }
  const span = table.s[hi] - table.s[lo]
  const k = span > 0 ? (s - table.s[lo]) / span : 0
  return table.t[lo] + k * (table.t[hi] - table.t[lo])
}

/** Level 9's tear and full moments from its ride: the jump gap's end and the next beat (the corkscrew, 31 s). */
export function partingTimes(track: TrackParams, table: ArcTable): PartingTimes {
  const jump = track.mechanics?.find((m) => m.kind === 'jumpGap')
  const landing = jump?.to ?? 1
  const next = track.rideV2?.beats?.find((b) => b.at > landing)?.at ?? 1
  return { tear: tAtShare(table, landing), full: tAtShare(table, next) }
}

/** The hole's mean radius with the car at track parameter `t`: 0 before the landing, full from the corkscrew on. */
export function holeRadius(times: PartingTimes, t: number): number {
  if (t <= times.tear) return 0
  const p = Math.min(1, (t - times.tear) / (times.full - times.tear))
  return PARTING.radius * (1 - (1 - p) ** PARTING.ease)
}
