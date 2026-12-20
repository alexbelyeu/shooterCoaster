/**
 * Ring the Bell (#1368), level 1's shoot-to-trigger set piece, pure: the High Striker beside the lift hill and the
 * fireworks battery its bell fires over the first drop. `HighStriker.tsx` draws and runs it.
 *
 * A hit on the striker's pad swings the mallet and drives the puck a notch up its column; hits while the mallet comes
 * back up (`STRIKE_GAP_S`) are lost, and the puck falls back `FALL_NOTCHES_PER_S` a second. At `RING_NOTCHES` the bell
 * rings: a few seconds of steady hitting, never one burst (#2009). Rung before the crest (`BELL_WINDOW`), the battery
 * fires `SHELL_COUNT` shells over the drop at fixed level times: each rises from the battery to its apex, a bonus target (`BELL_SHELL`,
 * outside `maxScore`) that bursts into fireworks when shot, or at its apex unscored. Not rung, they fizzle on the pad.
 * Times are level seconds; places are world units on the park's ride (`parkTrack.ts`).
 */
import type { Vec3 } from '@/utils/vec3'

/** How many shells the battery fires: the score bound's (`scoreSources/ringTheBell.ts`, so the shared JS needn't import this module). */
export { SHELL_COUNT } from '@/levels/scoreSources/ringTheBell'

/** The pad's collision target's id, and each shell's (`shellId`). */
export const STRIKER_PAD_ID = 'striker-pad'
export const SHELL_ID_PREFIX = 'bell-shell-'
export const shellId = (i: number) => `${SHELL_ID_PREFIX}${i}`

/**
 * Notches to the bell (#2009): held fire (a strike every `STRIKE_GAP_S`) rings it in 2 s, the pacing gate's model player
 * (3 hits a second) in about 2.7 s and a weaker one (2 a second) in 4 s: inside the ~5 s the lift keeps the pad in view.
 */
export const RING_NOTCHES = 8
/** How fast the puck slides back between hits. */
export const FALL_NOTCHES_PER_S = 0.2
/** The mallet's swing: the least time between two strikes that count, so each is its own jump of the puck. */
export const STRIKE_GAP_S = 0.25
/** Level seconds its pad takes hits: the lift hill, from the first sight of it to the crest. */
export const BELL_WINDOW = { from: 3, until: 12 } as const

/**
 * The striker's foot, on the outside of the lift's crest turn (the lift runs east along z 150 and turns south at its
 * top): ahead and to the right of the rider all the way up, never behind the lift's own rails. Its face turns to `FACES`,
 * the rider's place about 7 s in.
 */
export const STRIKER = { x: 490, z: 280 } as const
const FACES = { x: 60, z: 150 } as const
/** Its yaw (radians about +y) that turns its +z face to the rider. */
export const STRIKER_YAW = Math.atan2(FACES.x - STRIKER.x, FACES.z - STRIKER.z)

/** The striker's measures, world units up from its foot. */
export const STRIKER_SIZE = {
  /** The pad's centre and radius (drawn), and its hit radius: the whole plate and a little more, as an enemy's is. */
  padY: 22,
  padRadius: 14,
  padHitRadius: 24,
  /** The column's scale, from its bottom (the puck's rest) to the bell's underside. */
  scaleFrom: 30,
  scaleTo: 150,
  bellY: 158,
  bellRadius: 10,
} as const

/** The puck's run: where it stands, in notches, and when that was; when the bell rang (null until it does). */
export interface StrikerState {
  notches: number
  at: number
  rungAt: number | null
}

export function createStriker(): StrikerState {
  return { notches: 0, at: 0, rungAt: null }
}

export function resetStriker(s: StrikerState): void {
  s.notches = 0
  s.at = 0
  s.rungAt = null
}

/** The puck's height in notches at level time `t`: fallen back since the last hit, at the top once rung. */
export function notchesAt(s: StrikerState, t: number): number {
  if (s.rungAt !== null) return RING_NOTCHES
  return Math.max(0, s.notches - FALL_NOTCHES_PER_S * Math.max(0, t - s.at))
}

/** Whether the pad takes a hit at `t`: inside the window, and not rung yet. */
export function padOpen(s: StrikerState, t: number): boolean {
  return s.rungAt === null && t >= BELL_WINDOW.from && t < BELL_WINDOW.until
}

/** What a hit on the pad did: nothing (pad shut, or the mallet still swinging), a notch up, or rang the bell. */
export type Strike = 'lost' | 'up' | 'rang'

/** A hit on the pad at `t`. */
export function strike(s: StrikerState, t: number): Strike {
  if (!padOpen(s, t) || t - s.at < STRIKE_GAP_S) return 'lost'
  s.notches = notchesAt(s, t) + 1
  s.at = t
  if (s.notches < RING_NOTCHES) return 'up'
  s.rungAt = t
  return 'rang'
}

/** The puck's height up the scale, 0 (rest) to 1 (the bell), at `t`. */
export function puckFraction(s: StrikerState, t: number): number {
  return notchesAt(s, t) / RING_NOTCHES
}

/**
 * The battery, past the foot of the first drop on the outside of the turn after it (the drop runs south down x 400,
 * past the big wheel, and turns west into the tunnel): the drop faces it, so the shells rise through the rider's view on
 * the way down (`docs/RIDE-KIT.md` "What the rider must see", rule 3).
 */
export const BATTERY = { x: 480, z: -540 } as const
/** The first launch, the gap between launches and each shell's rise to its apex, level seconds. */
export const FIRST_LAUNCH = 13
export const LAUNCH_GAP = 0.22
export const RISE_S = 1.3
/** A shell's hit radius: a little over its glow, as a balloon's is. */
export const SHELL_HIT_RADIUS = 12

/** Each shell's apex from the battery's foot: across the drop's view (x), deeper or nearer (z), and up. */
const APEX: readonly [number, number, number][] = [
  [-60, 130, 40],
  [40, 160, -30],
  [-20, 110, -60],
  [60, 175, 30],
  [-90, 150, -20],
  [10, 190, 10],
  [60, 120, -60],
  [-40, 170, 50],
]

export function launchAt(i: number): number {
  return FIRST_LAUNCH + i * LAUNCH_GAP
}

/** When shell `i` bursts at its apex unless it was shot first. */
export function apexAt(i: number): number {
  return launchAt(i) + RISE_S
}

/** Shell `i`'s apex, the battery's foot at height `groundY`. */
export function shellApex<T extends Vec3>(i: number, groundY: number, out: T): T {
  const [dx, up, dz] = APEX[i]
  out.x = BATTERY.x + dx
  out.y = groundY + up
  out.z = BATTERY.z + dz
  return out
}

/**
 * Where shell `i` is at `t`, rising from the battery to its apex and easing out as a mortar shell does: true while it
 * rises; false before its launch (`out` left alone) and from its apex on, with `out` at the apex, where it bursts however
 * long the frame that took it there.
 */
export function shellPosition<T extends Vec3>(i: number, t: number, groundY: number, out: T): boolean {
  const u = Math.min(1, (t - launchAt(i)) / RISE_S)
  if (u < 0) return false
  const e = 1 - (1 - u) * (1 - u)
  const [dx, up, dz] = APEX[i]
  out.x = BATTERY.x + dx * e
  out.y = groundY + up * e
  out.z = BATTERY.z + dz * e
  return u < 1
}
