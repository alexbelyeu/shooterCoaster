import { HARBOUR, LIGHTHOUSE, MAST, STATION } from './config'

// The crosswind's tells in Sky Harbour (#1468, pure): where the harbour's windsocks and pennants fly and how a gust swings
// them, and the cloud streamers' look. `WindTells.tsx` drives them from `windNow()` (`combat/crosswind.hot.ts`).

/**
 * A windsock or pennant on its staff: the staff stands from `base` to the cloth's hoist at `y`, the cloth `length` long.
 * A pennant is the sock's cone flattened (`flat` of its depth).
 */
export interface Flag {
  x: number
  z: number
  base: number
  y: number
  length: number
  flat: number
  /** Its own flutter's phase, so no two flap in step. */
  phase: number
}

const SOCK = 1
const PENNANT = 0.08
/** The lighthouse's gallery deck and its cap, a cone of `CAP_RADIUS` at its base up to its tip (`skyGeometry.ts` `harbourGeometry`). */
const GALLERY_Y = HARBOUR.top + 24 + LIGHTHOUSE.height + 8
export const CAP_BASE_Y = HARBOUR.top + 24 + LIGHTHOUSE.height + 38
export const CAP_TIP_Y = HARBOUR.top + 24 + LIGHTHOUSE.height + 72
export const CAP_RADIUS = LIGHTHOUSE.radius * 0.85
const MAST_HEAD_Y = HARBOUR.top + MAST.height + 12
/** The pier's deck and its west end on the turf, ahead of the car leaving the station (`skyGeometry.ts` `PIER`). */
const PIER_DECK = HARBOUR.top + 8.6
const PIER_WEST = STATION.x - 46

export const FLAGS: readonly Flag[] = [
  // A pennant on a staff from the lighthouse cap's tip, and a windsock on the gallery rail hoisted over the cap so it can't stream through it (#1530)
  { x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, base: CAP_TIP_Y - 6, y: CAP_TIP_Y + 52, length: 46, flat: PENNANT, phase: 0 },
  { x: LIGHTHOUSE.x - LIGHTHOUSE.radius * 1.15, z: LIGHTHOUSE.z, base: GALLERY_Y, y: CAP_TIP_Y + 12, length: 32, flat: SOCK, phase: 1.3 },
  // A windsock on the mooring mast's head, over the airship's nose
  { x: MAST.x, z: MAST.z, base: MAST_HEAD_Y, y: MAST_HEAD_Y + 40, length: 34, flat: SOCK, phase: 2.1 },
  // Pennants on both rails of the pier's west end
  ...[-1, 1].flatMap((s, i) => [0, 22].map((dx, j) => ({
    x: PIER_WEST + dx,
    z: STATION.z + s * 16,
    base: PIER_DECK,
    y: PIER_DECK + 30,
    length: 13,
    flat: PENNANT,
    phase: 3 + i * 1.7 + j * 0.9,
  }))),
]

export const FLAG_SWING = {
  /** Radians below the horizontal: hanging limp between gusts (just off the staff), and streaming in a full gust. */
  limp: Math.PI / 2 - 0.14,
  streaming: 0.12,
  /** Its flutter in a gust (radians at full strength) and how fast (radians a game second). */
  flutter: 0.1,
  rate: 11,
} as const

/** A flag's swing: `yaw` about up (its cloth along +x at 0), `droop` below the horizontal. */
export interface FlagPose {
  yaw: number
  droop: number
}

/**
 * The swing of a flag in a gust of `wind` (`windNow()`: -1..1, + blows right across the view) seen along a camera whose
 * right is (`rightX`, `rightZ`) in plan: it streams downwind, rising from limp as the gust strengthens and fluttering
 * with it. Between gusts it hangs limp and keeps its last heading, so it never spins while it hangs.
 */
export function flagPose(wind: number, rightX: number, rightZ: number, time: number, phase: number, out: FlagPose): FlagPose {
  const strength = Math.min(1, Math.abs(wind))
  const plan = Math.hypot(rightX, rightZ)
  if (strength > 0 && plan > 1e-6) {
    const s = Math.sign(wind) / plan
    out.yaw = Math.atan2(-rightZ * s, rightX * s)
  }
  const flutter = FLAG_SWING.flutter * strength * Math.sin(time * FLAG_SWING.rate + phase)
  out.droop = FLAG_SWING.limp + (FLAG_SWING.streaming - FLAG_SWING.limp) * strength + flutter
  return out
}

/**
 * The cloud streamers (`shared/viewStreaks.ts`): long soft wisps racing across the view downwind while a gust blows,
 * as many as its strength calls for. `dir` is for a gust to the right; a gust to the left mirrors it.
 */
export const STREAMERS = {
  count: 140,
  color: 0xfff6ee,
  opacity: 0.5,
  dir: [1, -0.04] as const,
  speed: 260,
  length: 34,
  width: 1.1,
  gust: 0.35,
} as const
