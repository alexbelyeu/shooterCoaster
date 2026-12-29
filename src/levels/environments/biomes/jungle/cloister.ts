import type { ArcTable } from '@/track/arcLength'
import { trackFrameAt } from '@/levels/environments/shared/trackClearance'
import type { HeightFunction } from '@/utils/terrainNoise'
import { CLOISTER } from './config'
import { besideRails } from './jungleLayout'

// The Guardian's cloister (#2951), pure: half-way up the helix the Bloom's nave gives way to a ruined gallery of his own
// temple. The rails run in through a gate carved as his head, its mouth the doorway, along a wall of his faces under a
// broken roof, open to the valley on the inside, and out into the light again, a second or two before he wakes. His
// eyes light one pair after another ahead of the car.

/** A bay's middle on the rails, its heading, and how far under the rails its wall's (left) and its columns' (right) foot is. */
export interface Bay {
  x: number
  y: number
  z: number
  /** Turns the model's +x along the rails; its +z is then their right. */
  yaw: number
  wallFoot: number
  columnFoot: number
}

/** The frame of the rails at `s`, `length` of them. */
function bayAt(track: ArcTable, groundFn: HeightFunction, s: number, length: number): Bay {
  const f = trackFrameAt(track, s)
  const foot = (side: number) => {
    const corners = [-0.6, 0, 0.6].flatMap((k) => [side, side * 1.8].map((off) => besideRails(track, s + k * length, off)))
    return Math.min(...corners.map((p) => groundFn(p.x, p.z))) - CLOISTER.sink - f.y
  }
  return { x: f.x, y: f.y, z: f.z, yaw: Math.atan2(-f.tz, f.tx), wallFoot: foot(-CLOISTER.half), columnFoot: foot(CLOISTER.half) }
}

export const BAY_LENGTH = (CLOISTER.to - CLOISTER.from) / CLOISTER.bays

export function cloisterBays(track: ArcTable, groundFn: HeightFunction): Bay[] {
  return Array.from({ length: CLOISTER.bays }, (_, k) => bayAt(track, groundFn, CLOISTER.from + (k + 0.5) * BAY_LENGTH, BAY_LENGTH))
}

export const cloisterGate = (track: ArcTable, groundFn: HeightFunction): Bay => bayAt(track, groundFn, CLOISTER.from, BAY_LENGTH / 2)

/** The bays with his face on their wall, and those the roof has fallen in over. */
export const FACE_BAYS: readonly number[] = [1, 3, 5]
export const FALLEN_BAYS: readonly number[] = [4]

/**
 * It is in the scene once the car has turned its back on it into the helix (34 s): before that it stands behind the frog all down the
 * east valley, and held that picture 0.8 s longer.
 */
export const STANDS_FROM = CLOISTER.from - 650

/** Arc units ahead of the car his eyes light: the gate's from the first of the climb it is seen on, then the faces'. */
const LIGHT_AHEAD = { gate: 330, face: 150 } as const

/** How many of his pairs of eyes are alight with the car `ridden` along: the gate's first, then each face's. */
export function eyesLit(ridden: number): number {
  if (ridden < CLOISTER.from - LIGHT_AHEAD.gate) return 0
  return 1 + FACE_BAYS.filter((k) => ridden > CLOISTER.from + (k + 0.5) * BAY_LENGTH - LIGHT_AHEAD.face).length
}
