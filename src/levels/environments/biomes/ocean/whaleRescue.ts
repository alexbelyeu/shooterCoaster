/**
 * Free the Whale (#1380, level 3's shoot-to-trigger): a whale tangled in a ghost net beside the glass tunnel, the net's
 * four floats targets the rider shoots as the car passes. All four shot before the car leaves the tunnel frees it.
 * Placed from the track's glass tunnel, so it is the same every run. Its per-frame pose is in `whaleRescue.hot.ts`.
 */
import type { ArcTable } from '@/track/arcLength'
import { sampleAtOrAfter } from '@/track/setPieces'
import { rideHeading } from './whaleBreach'

export const RESCUE = {
  /** The whale's place along the tunnel (0 entry, 1 exit): level 3's corner, seen dead ahead from the splashdown. */
  at: 0.55,
  /** Right of the ride (the outside of level 3's corner, where the track turns away from it), this far from the rails. */
  side: 1,
  offset: 45,
  /** Its centre this far above the rails (the tunnel's floor is ~20 under the sea, the seabed ~20 under that). */
  up: 2,
  length: 80,
} as const

/** The floats, in the whale's frame × its length: x toward the track, y up, z toward its nose (it faces the oncoming car). */
const FLOATS: readonly (readonly [number, number, number])[] = [
  [0.16, 0.12, 0.3],
  [0.2, -0.02, 0.1],
  [0.16, 0.12, -0.1],
  [0.2, -0.02, -0.3],
]
export const FLOAT_COUNT = FLOATS.length
/** Each float scores `WHALE_FLOAT` and the fourth adds `WHALE_FREED` (`scoring.ts`), bonuses outside `maxScore` like Ring the Bell's shells. */
export const FLOAT = { radius: 3.2, hitRadius: 5 } as const
export const FREED_LABEL = 'Whale Freed!'

export interface Point3 {
  x: number
  y: number
  z: number
}

export interface RescueSite extends Point3 {
  /** Where its nose points (at the oncoming car), and toward the track, in plan. */
  dirX: number
  dirZ: number
  inX: number
  inZ: number
  floats: Point3[]
  /** Arc distances of the tunnel's entry and exit: the floats can be shot only while the car is between them. */
  openS: number
  closeS: number
}

/** The whale beside the track's first glass tunnel; null on a track without one. */
export function rescueSite(table: ArcTable): RescueSite | null {
  const span = table.tunnels?.find((t) => t.glass)
  if (!span) return null
  const i = sampleAtOrAfter(table, span.fromS + RESCUE.at * (span.toS - span.fromS))
  const h = rideHeading(table, i)
  // Right of the ride is (-h.z, h.x); the whale is there, so the track is the other way.
  const inX = h.z * RESCUE.side
  const inZ = -h.x * RESCUE.side
  const x = table.x[i] - inX * RESCUE.offset
  const z = table.z[i] - inZ * RESCUE.offset
  const y = table.y[i] + RESCUE.up
  const L = RESCUE.length
  const floats = FLOATS.map(([fx, fy, fz]) => ({
    x: x + (inX * fx - h.x * fz) * L,
    y: y + fy * L,
    z: z + (inZ * fx - h.z * fz) * L,
  }))
  return { x, y, z, dirX: -h.x, dirZ: -h.z, inX, inZ, floats, openS: span.fromS, closeS: span.toS }
}

/** Freed: every float shot while the car was in reach of them. */
export function isFreed(shot: number): boolean {
  return shot >= FLOAT_COUNT
}
