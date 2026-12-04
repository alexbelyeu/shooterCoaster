import { SLIP_THE_MOORINGS } from '@/levels/scoring'
import type { Vec3 } from '@/utils/vec3'
import { AIRSHIP, HARBOUR, MAST } from './config'

/**
 * Slip the Moorings (#1399): level 9's airship rides at the mooring mast on three lines, each with a brass shackle. Shoot
 * all three while the car rides the corkscrew past the mast and the ship swings free, rises and drifts out over the helix,
 * where its hold drops crates on striped chutes past the rider; the raiders aboard bail out on their kites. Miss one and
 * it stays moored. Pure: times are level seconds, places world units; the ship's pose is its nose (the geometry's origin,
 * `skyGeometry.ts` `airshipGeometry`) and its yaw.
 */

export const SHACKLE_ID_PREFIX = 'mooring-shackle-'
export const shackleId = (i: number) => `${SHACKLE_ID_PREFIX}${i}`
export const CRATE_ID_PREFIX = 'cargo-crate-'
export const crateId = (i: number) => `${CRATE_ID_PREFIX}${i}`

export const LINE_COUNT = 3
/** The level seconds the shackles can be shot: the run up to the corkscrew and the corkscrew itself, before the helix. */
export const SHACKLE_WINDOW = { from: 22, until: 33 } as const
/** A shackle's shot reach (its ring is ~9 across: the line's eye counts too). */
export const SHACKLE_HIT_RADIUS = 16
/** How far along each line, from the mast, its shackle sits. */
const SHACKLE_ALONG = 0.8

/** The mast head the lines are made fast to. */
export const MAST_HEAD = { x: MAST.x, y: HARBOUR.top + MAST.height + 8, z: MAST.z } as const
const MOORED_YAW = AIRSHIP.yaw
/** The moored nose: `AIRSHIP.lines` from the mast head along the tail's heading, a little under the head. */
export const MOORED_NOSE = {
  x: MAST_HEAD.x - Math.sin(MOORED_YAW) * AIRSHIP.lines,
  y: HARBOUR.top + MAST.height - AIRSHIP.radius * 0.2,
  z: MAST_HEAD.z - Math.cos(MOORED_YAW) * AIRSHIP.lines,
} as const
/** Where each line meets the nose, in the ship's frame (+x its right, +z its nose): top, port and starboard. */
const NOSE_EYES = [
  { x: 0, y: 22, z: -10 },
  { x: -22, y: -12, z: -10 },
  { x: 22, y: -12, z: -10 },
] as const
/** The gondola under the envelope, in the ship's frame: where the crates fall from and the raiders jump. */
const GONDOLA = { x: 0, y: -AIRSHIP.radius * 1.35, z: -AIRSHIP.length * 0.45 } as const
/** The moored sway: radians of yaw about the nose (the lines hold the nose still), and how fast (radians a second). */
const SWAY = { yaw: 0.05, rate: 0.35 } as const

/** The helix the ship drifts over (`skyTrack.ts` `HELIX`): its centre in plan, from the built track (`airshipRelease.test.ts`). */
export const HELIX_CENTRE = { x: -120, z: 705 } as const
/**
 * The drift: `seconds` to swing round nose east and rise to `to` (the nose, the ship's middle over the helix's centre),
 * the height eased in faster than the ground covered so it clears the rails it crosses; then on east at `after` units a second.
 */
export const DRIFT = {
  seconds: 6,
  to: { x: HELIX_CENTRE.x + AIRSHIP.length / 2, y: 400, z: HELIX_CENTRE.z },
  yaw: Math.PI / 2,
  after: 12,
} as const

/**
 * The cargo: crate `i` drops from the gondola at `first + i * gap`, opens its chute and sinks `sink` units a second for
 * `seconds`, gliding out to `ring` from the helix's centre on bearing `crateBearing(i)`: past the rails, ahead of the rider
 * as the car comes round, so each falls past the car.
 */
export const CARGO = { first: 33, gap: 0.65, seconds: 5, sink: 40, ring: 520, afterRelease: 2 } as const
export const CRATE_COUNT = SLIP_THE_MOORINGS.crates
export const CRATE_HIT_RADIUS = 14
/**
 * The rider's bearing round the helix's centre (atan2 of z, x; radians) at `at` s and how fast it turns: a crate glides out
 * to where the rider's bearing will be `lead` short of it as it falls past (`look` s after its drop).
 */
const HELIX_RIDE = { at: 35, bearing: (84 * Math.PI) / 180, rate: (-76 * Math.PI) / 180, lead: (32 * Math.PI) / 180, look: 2.6 } as const

/**
 * The raiders bailing out of the gondola as its hold opens (`bailOutAt`): each kite flies from it to its spot round the helix
 * in `seconds`.
 */
export const BAIL_OUT = {
  seconds: 2.5,
  spots: [
    { x: -540, y: 240, z: 880 },
    { x: -300, y: 260, z: 1090 },
    { x: -60, y: 270, z: 1100 },
    { x: 160, y: 260, z: 1010 },
  ],
} as const

export interface ShipPose extends Vec3 {
  yaw: number
}

export interface MooringState {
  cut: boolean[]
  /** The level second the last line was cut; null while moored. */
  releasedAt: number | null
}

export function createMoorings(): MooringState {
  return { cut: Array.from({ length: LINE_COUNT }, () => false), releasedAt: null }
}

export function resetMoorings(s: MooringState): void {
  s.cut.fill(false)
  s.releasedAt = null
}

/** Whether the shackles can be shot at `t`. */
export function shacklesOpen(s: MooringState, t: number): boolean {
  return s.releasedAt === null && t >= SHACKLE_WINDOW.from && t < SHACKLE_WINDOW.until
}

/** Cuts line `i` at `t`; true when it was the last one, releasing the ship. A cut line, or one outside the window, does nothing. */
export function cutLine(s: MooringState, i: number, t: number): boolean {
  if (!shacklesOpen(s, t) || s.cut[i]) return false
  s.cut[i] = true
  if (s.cut.some((c) => !c)) return false
  s.releasedAt = t
  return true
}

/** A point of the ship's frame in the world, the ship at `pose`. */
function shipToWorld<T extends Vec3>(pose: ShipPose, p: Vec3, out: T): T {
  const c = Math.cos(pose.yaw)
  const s = Math.sin(pose.yaw)
  out.x = pose.x + p.x * c + p.z * s
  out.y = pose.y + p.y
  out.z = pose.z - p.x * s + p.z * c
  return out
}

const smooth = (u: number) => u * u * (3 - 2 * u)

/** The ship's nose and yaw at `t`: swaying at the mast while moored, then swinging free and drifting over the helix. */
export function shipPose<T extends ShipPose>(releasedAt: number | null, t: number, out: T): T {
  const sway = SWAY.yaw * Math.sin(t * SWAY.rate)
  if (releasedAt === null || t <= releasedAt) {
    out.x = MOORED_NOSE.x
    out.y = MOORED_NOSE.y
    out.z = MOORED_NOSE.z
    out.yaw = MOORED_YAW + sway
    return out
  }
  const age = t - releasedAt
  const u = Math.min(1, age / DRIFT.seconds)
  const ground = smooth(u)
  const rise = 1 - (1 - u) ** 3
  const on = Math.max(0, age - DRIFT.seconds) * DRIFT.after
  out.x = MOORED_NOSE.x + (DRIFT.to.x - MOORED_NOSE.x) * ground + on
  out.y = MOORED_NOSE.y + (DRIFT.to.y - MOORED_NOSE.y) * rise
  out.z = MOORED_NOSE.z + (DRIFT.to.z - MOORED_NOSE.z) * ground
  out.yaw = MOORED_YAW + sway * (1 - u) + (DRIFT.yaw - MOORED_YAW) * smooth(Math.min(1, age / (DRIFT.seconds * 0.6)))
  return out
}

/** Where line `i` meets the nose, the ship at `pose`. */
export function noseEye<T extends Vec3>(i: number, pose: ShipPose, out: T): T {
  return shipToWorld(pose, NOSE_EYES[i], out)
}

/** Line `i`'s shackle on the moored ship. */
export function shacklePoint<T extends Vec3>(i: number, out: T): T {
  const pose: ShipPose = { ...MOORED_NOSE, yaw: MOORED_YAW }
  noseEye(i, pose, out)
  out.x = MAST_HEAD.x + (out.x - MAST_HEAD.x) * SHACKLE_ALONG
  out.y = MAST_HEAD.y + (out.y - MAST_HEAD.y) * SHACKLE_ALONG
  out.z = MAST_HEAD.z + (out.z - MAST_HEAD.z) * SHACKLE_ALONG
  return out
}

/** The gondola, the ship at `pose`. */
export function gondolaPoint<T extends Vec3>(pose: ShipPose, out: T): T {
  return shipToWorld(pose, GONDOLA, out)
}

/**
 * The level second the raiders bail out of a ship released at `releasedAt`: with the first crate (`CARGO.first`), so they fill
 * the helix's thin stretch rather than the busy run into the corkscrew, or at once from a ship released later.
 */
export function bailOutAt(releasedAt: number): number {
  return Math.max(releasedAt, CARGO.first)
}

export function crateDropAt(i: number): number {
  return CARGO.first + i * CARGO.gap
}

/** Crate `i`'s glide bearing round the helix's centre (radians, atan2 of z, x). */
export function crateBearing(i: number): number {
  return HELIX_RIDE.bearing + HELIX_RIDE.rate * (crateDropAt(i) + HELIX_RIDE.look - HELIX_RIDE.at) - HELIX_RIDE.lead
}

/** Whether crate `i` drops at all: only from a ship released `CARGO.afterRelease` s before its drop, up and clear of the corkscrew. */
export function crateDrops(i: number, releasedAt: number | null): boolean {
  return releasedAt !== null && releasedAt + CARGO.afterRelease <= crateDropAt(i)
}

const _pose: ShipPose = { x: 0, y: 0, z: 0, yaw: 0 }

/**
 * Crate `i` at `t` into `out`: out of the gondola at its drop, gliding out to its bearing on `CARGO.ring` (most of the way
 * while it is still high, so it crosses the rails well above them) as it sinks. False before its drop, after its fall or
 * when it never drops.
 */
export function cratePosition<T extends Vec3>(i: number, releasedAt: number | null, t: number, out: T): boolean {
  if (!crateDrops(i, releasedAt)) return false
  const drop = crateDropAt(i)
  const age = t - drop
  if (age < 0 || age > CARGO.seconds) return false
  gondolaPoint(shipPose(releasedAt, drop, _pose), out)
  const bearing = crateBearing(i)
  const gx = HELIX_CENTRE.x + Math.cos(bearing) * CARGO.ring
  const gz = HELIX_CENTRE.z + Math.sin(bearing) * CARGO.ring
  const out3 = 1 - (1 - age / CARGO.seconds) ** 4
  out.x += (gx - out.x) * out3
  out.z += (gz - out.z) * out3
  out.y -= CARGO.sink * age
  return true
}
