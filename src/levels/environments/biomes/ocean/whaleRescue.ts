/**
 * Free the Whale (#1380, level 3's shoot-to-trigger): a whale tangled in a ghost net beside the glass tunnel, the net's
 * four floats targets the rider shoots as the car passes. All four shot before the car leaves the tunnel frees it.
 * Placed from the track's glass tunnel by the level's `mechanics.whaleRescue`, so it is the same every run. Its per-frame
 * pose is in `whaleRescue.hot.ts`.
 */
import type { ArcTable } from '@/track/arcLength'
import { sampleAtOrAfter } from '@/track/setPieces'
import { rideHeading } from '../../shared/trackClearance'

/**
 * Where Free the Whale's netted whale hangs (#1380, #1521): beside the track's first glass
 * tunnel, so it is the same every run. Its size and floats are the whale's own (`RESCUE_LENGTH`, `FLOATS`).
 */
export interface WhaleRescueSpec {
  /** Its place along the tunnel (0 entry, 1 exit). */
  at: number
  /** Which side of the ride: 1 right, -1 left. */
  side: 1 | -1
  /** Its centre this far from the rails, in plan. */
  offset: number
  /** Its centre this far above the rails. */
  up: number
}

/** The netted whale's length; where it hangs is the level's (`WhaleRescueSpec`). */
export const RESCUE_LENGTH = 80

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
  /** The spec's side of the ride: 1 right, -1 left. */
  side: 1 | -1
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

/** The whale beside the track's first glass tunnel, where `spec` puts it; null on a track without one. */
export function rescueSite(table: ArcTable, spec: WhaleRescueSpec): RescueSite | null {
  const span = table.tunnels?.find((t) => t.glass)
  if (!span) return null
  const i = sampleAtOrAfter(table, span.fromS + spec.at * (span.toS - span.fromS))
  const h = rideHeading(table, i)
  // Right of the ride is (-h.z, h.x); the whale is `side` of it, so the track is the other way.
  const inX = h.z * spec.side
  const inZ = -h.x * spec.side
  const x = table.x[i] - inX * spec.offset
  const z = table.z[i] - inZ * spec.offset
  const y = table.y[i] + spec.up
  const L = RESCUE_LENGTH
  const floats = FLOATS.map(([fx, fy, fz]) => ({
    x: x + (inX * fx - h.x * fz) * L,
    y: y + fy * L,
    z: z + (inZ * fx - h.z * fz) * L,
  }))
  return { x, y, z, side: spec.side, dirX: -h.x, dirZ: -h.z, inX, inZ, floats, openS: span.fromS, closeS: span.toS }
}

/** Freed: every float shot while the car was in reach of them. */
export function isFreed(shot: number): boolean {
  return shot >= FLOAT_COUNT
}
