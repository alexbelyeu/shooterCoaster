import type { ArcTable } from '@/track/arcLength'
import { dot, sub, type Vec3 } from '@/utils/vec3'
import type { HeightFunction } from '@/utils/terrainNoise'
import { indexAhead, terrainClear, trackView } from './riderView'

/** A trackside slot's approach cone around the rig's look direction (`inViewOnApproach`). */
const APPROACH_CONE_COS = Math.cos((40 * Math.PI) / 180)

/**
 * A slot must be in view on its approach: inside the rig's look cone and readable from the rider
 * `VIEW_LEAD` before it (or at activation, if nearer) and still `VIEW_HOLD` further on.
 */
export const VIEW_LEAD = 1100
export const VIEW_HOLD = 400

/** The eyes of the approach's looks, every `FACING_STEP` from `VIEW_LEAD` to `FACING_LAST` before the slot, that have `p` in their cone. */
export function eyesSeeing(table: ArcTable, riderIndex: number, ahead: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction): Vec3[] {
  const eyes: Vec3[] = []
  for (let at = Math.max(0, ahead - VIEW_LEAD); at <= ahead - FACING_LAST; at += FACING_STEP) {
    if (lookCos(table, riderIndex, at, p, reach, trackScale, ground) >= APPROACH_CONE_COS) {
      eyes.push(trackView(table, indexAhead(table, riderIndex, at), trackScale).eye)
    }
  }
  return eyes
}

export function inViewOnApproach(
  table: ArcTable, riderIndex: number, ahead: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction,
): boolean {
  const from = Math.max(0, ahead - VIEW_LEAD)
  return lookCos(table, riderIndex, from, p, reach, trackScale, ground) >= APPROACH_CONE_COS
    && lookCos(table, riderIndex, from + VIEW_HOLD, p, reach, trackScale, ground) >= APPROACH_CONE_COS
}

/** The looks `approachFacing` sums: every `FACING_STEP` from the second look of `inViewOnApproach` to `FACING_LAST` before the slot. */
const FACING_STEP = 100
const FACING_LAST = 300

/** How squarely the rider faces `p` over the near approach, summed over its looks. */
export function approachFacing(table: ArcTable, riderIndex: number, ahead: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction): number {
  let sum = 0
  for (let at = Math.max(0, ahead - VIEW_LEAD + VIEW_HOLD); at <= ahead - FACING_LAST; at += FACING_STEP) {
    sum += lookCos(table, riderIndex, at, p, reach, trackScale, ground)
  }
  return sum
}

/** Cosine between the rider's look `at` past `riderIndex` and the way to `p`; -1 past `reach` or, given its `ground`, behind it. */
function lookCos(table: ArcTable, riderIndex: number, at: number, p: Vec3, reach: number, trackScale: number, ground?: HeightFunction): number {
  const { eye, dir } = trackView(table, indexAhead(table, riderIndex, at), trackScale)
  const d = sub(p, eye)
  const len = Math.hypot(d.x, d.y, d.z)
  if (len > reach) return -1
  return ground && !terrainClear(eye, p, ground) ? -1 : dot(d, dir) / len
}
