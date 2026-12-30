import type { ArcTable } from '@/track/arcLength'
import { GUARDIAN_SITE } from '@/levels/environments/biomes/jungle/config'
import { GUARDIAN_SCALE } from './guardianMotion.hot'

// The Temple Guardian's throat (level 8, #1419), pure and cold: where on the finale's straight it lays its head across the
// rails, worked out from the track, so the level's dark section (`jungleTrack.ts`) and the boss (`TempleGuardian.tsx`)
// agree on it and it follows the straight wherever the ride moves it.

/** The lowered stance in its model frame (`guardianAssets.ts`): the rails run down its throat along -z, at `railY`. */
export const GUARDIAN_THROAT = {
  railY: 416,
  /** The rails' z at its lips and at its heart, the throat's back wall. */
  mouthZ: 196,
  heartZ: 42,
  /** The throat's inside: `halfWidth` either side of the rails, floor and roof (model units). */
  halfWidth: 24,
  floorY: 411,
  roofY: 449,
  /** The finale's straight: heading within `aimDeg` of `GUARDIAN_SITE`, as straight as `straightDeg` over `straightRun` behind. */
  aimDeg: 15,
  straightDeg: 0.5,
  straightRun: 300,
  /**
   * Its heart this far short of the straight's end: the brake corner follows the kill at once (the run ends on the fight), and
   * the car never rides on past the heart with the head still down (it pulls back first, `GUARDIAN_DIVE.recoilAhead`).
   */
  endMargin: 20,
} as const

/**
 * Its mouth at the lips (#2130), in the same frame: the opening a rounded rectangle (a superellipse of power `round`) round the
 * rails, `rx` by `ry` about `cy`, the lips `lip` thick and standing `depth` proud of `mouthZ`, their carved bead `bead` inside
 * the opening. It narrows to the throat behind the lips; the opening keeps clear of the car as the throat does.
 */
export const GUARDIAN_MAW = { rx: 178, ry: 42, cy: 412, lip: 30, depth: 60, round: 4, bead: 3 } as const

export interface ThroatPose {
  x: number
  y: number
  z: number
  /** Rotation order YXZ: its face turned to the oncoming car, pitched down the straight's grade. */
  yaw: number
  pitch: number
}

export interface GuardianThroat {
  /** Arc distances along the track: its lips and its heart. */
  mouthS: number
  heartS: number
  pose: ThroatPose
  /** Unit heading down its throat, lips to heart, in the world. */
  along: readonly [number, number, number]
}

const DEG = Math.PI / 180

/** The sample at or before arc distance `dist`. */
function sampleAt(table: ArcTable, dist: number): number {
  let lo = 0
  let hi = table.count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (table.s[mid] <= dist) lo = mid
    else hi = mid
  }
  return lo
}

const heading = (table: ArcTable, i: number) => Math.atan2(table.x[i + 1] - table.x[i], table.z[i + 1] - table.z[i])
const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/** The last sample of a straight run at the Guardian's site, or -1: the finale's straight on level 8's track. */
export function finaleStraightEnd(table: ArcTable): number {
  for (let i = table.count - 2; i > 0; i--) {
    if (table.s[i] < GUARDIAN_THROAT.straightRun) break
    const h = heading(table, i)
    const toSite = Math.atan2(GUARDIAN_SITE.x - table.x[i], GUARDIAN_SITE.z - table.z[i])
    if (turn(h, toSite) > GUARDIAN_THROAT.aimDeg * DEG) continue
    const back = sampleAt(table, table.s[i] - GUARDIAN_THROAT.straightRun)
    if (turn(h, heading(table, back)) <= GUARDIAN_THROAT.straightDeg * DEG) return i
  }
  return -1
}

/** Its head across the rails at the end of the finale's straight, or null on a track without one (it fights standing). */
export function guardianThroat(table: ArcTable): GuardianThroat | null {
  const end = finaleStraightEnd(table)
  if (end < 0) return null
  const heartS = table.s[end] - GUARDIAN_THROAT.endMargin
  const mouthS = heartS - (GUARDIAN_THROAT.mouthZ - GUARDIAN_THROAT.heartZ) * GUARDIAN_SCALE
  if (mouthS < 0) return null
  const m = sampleAt(table, mouthS)
  const b = sampleAt(table, heartS)
  const fx = table.x[b] - table.x[m]
  const fy = table.y[b] - table.y[m]
  const fz = table.z[b] - table.z[m]
  const len = Math.hypot(fx, fy, fz)
  const yaw = Math.atan2(-fx, -fz)
  const pitch = Math.asin(fy / len)
  // Its lips' rail point, (0, railY, mouthZ) in its model frame, onto the mouth's sample: rotate by pitch (x), then yaw (y).
  const ly = GUARDIAN_THROAT.railY * Math.cos(pitch) - GUARDIAN_THROAT.mouthZ * Math.sin(pitch)
  const lz = GUARDIAN_THROAT.railY * Math.sin(pitch) + GUARDIAN_THROAT.mouthZ * Math.cos(pitch)
  return {
    mouthS,
    heartS,
    along: [fx / len, fy / len, fz / len],
    pose: {
      x: table.x[m] - lz * Math.sin(yaw) * GUARDIAN_SCALE,
      y: table.y[m] - ly * GUARDIAN_SCALE,
      z: table.z[m] - lz * Math.cos(yaw) * GUARDIAN_SCALE,
      yaw,
      pitch,
    },
  }
}
