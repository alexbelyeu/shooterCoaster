import { GUARDIAN_BODY } from './bossBodies'
import { clamp01, smooth, windowAmount, windowCycle, type ExposureWindow } from './bossCycle.hot'

// The Temple Guardian's motion (level 8, #1180), pure: it tears out of the ground, leans over the track, slams its fists
// with its glyphs shut and hurls the rubble they knock loose, then crumbles.

export { GUARDIAN_BODY }

/**
 * Its model's scale in the world: 1.4 km to 2.1 km ahead of the rider through the fight (`GUARDIAN_SITE`), it is built
 * ~830 tall and stands ~790, its head under the HUD to the run's end; its weak points' radii are sized for it (`bossSpecs.ts`).
 */
export const GUARDIAN_SCALE = 0.95

export const GUARDIAN_RISE = {
  /** More than its ~790 height in the world: it tears out of the ground from below. */
  depth: 850,
  riseS: 2.2,
  /** Its glyphs open once this share of the rise is done (its chest clear of the ground). */
  openAt: 0.7,
  /** The judder of stone grinding up through stone. */
  shudder: 10,
} as const

/**
 * The slam cycle: every `period` s from `first` it raises its fists (`raiseS`), smashes them down (`impactS`) and recovers
 * (`openS`, the window's length): its glyphs shut for the whole slam (#1059), open the rest of the cycle.
 */
export const GUARDIAN_SLAM: ExposureWindow & { raiseS: number; impactS: number } = {
  first: 3.6,
  period: 4.4,
  openS: 1.15,
  rampS: 0.2,
  raiseS: 0.7,
  impactS: 0.85,
}

/** Leans over the track once risen, rearing back as it raises its fists and over again as they come down. */
export const GUARDIAN_LEAN = { rest: 0.16, rear: 0.24, tau: 0.2 } as const

/** Its jaw grinds open while its glyphs are open. */
export const GUARDIAN_JAW = { open: 0.32, grind: 0.04, grindHz: 1.8 } as const

/**
 * Rubble it hurls from each fist at a slam's impact: a lob past the rider's shoulder, high enough to fall on them. Unshot, it
 * crashes past with a jolt.
 */
export const GUARDIAN_RUBBLE_FLIGHT = {
  flightS: 2.6,
  arc: 520,
  /** Passes the camera this far to the side (one each side) and below. */
  side: 110,
  drop: 25,
  /** Fraction of a flight it keeps going past the camera. */
  overshoot: 0.15,
  pool: 6,
} as const

export const GUARDIAN_DEFEAT = {
  /** Its stone cracks: the break bursts. */
  breakS: 0.35,
  /** The dust cloud rolls out over the ride. */
  dustS: 1.1,
  sinkS: 2.6,
  sinkDepth: 700,
  /** It crumbles forward, onto the track, as it sinks. */
  tilt: 0.3,
} as const

/** Where it breaks, in its local frame: its head and its chest, each a burst of blocks and moss. */
export const GUARDIAN_BREAK_POINTS: readonly (readonly [number, number, number])[] = [
  [0, GUARDIAN_BODY.head[1], 120],
  [0, 230, 140],
]

/** Where the dust clouds burst, as shares of the way from it to the rider: the last one on the ride. */
export const GUARDIAN_DUST_ALONG: readonly number[] = [0.55, 0.92]

/** Its own bursts at once on defeat, for the effects pool (`deathStyles.test.ts`). */
export const GUARDIAN_DEFEAT_BURSTS = GUARDIAN_BREAK_POINTS.length + GUARDIAN_DUST_ALONG.length

/** Below the ground at first, tearing up through it over `riseS`, juddering until it is out. */
export function riseOffset(age: number): number {
  const { depth, riseS, shudder } = GUARDIAN_RISE
  const t = clamp01(age / riseS)
  return -depth * (1 - smooth(t)) + (t < 1 ? Math.sin(age * 47) * shudder * (1 - t) : 0)
}

/** Its fists: 0 at rest, 1 raised over its head, below 0 smashed into the ground at the impact. */
export function slamRaise(age: number): number {
  const { openS, raiseS, impactS } = GUARDIAN_SLAM
  const u = windowCycle(GUARDIAN_SLAM, age)
  if (u < 0 || u >= openS) return 0
  if (u < raiseS) return smooth(u / raiseS)
  if (u < impactS) return 1 - 1.2 * smooth((u - raiseS) / (impactS - raiseS))
  return -0.2 * (1 - smooth((u - impactS) / (openS - impactS)))
}

/** Whether a slam's impact fell between `prev` and `now`: the jolt, the dust and the rubble. */
export function slamImpactBetween(prev: number, now: number): boolean {
  const a = windowCycle(GUARDIAN_SLAM, prev)
  const b = windowCycle(GUARDIAN_SLAM, now)
  const at = GUARDIAN_SLAM.impactS
  return b < a ? b >= at : a < at && b >= at
}

/** Every glyph is shut while it is still tearing out of the ground and through each slam (#1059). */
export function guardianShut(age: number): boolean {
  if (age < GUARDIAN_RISE.riseS * GUARDIAN_RISE.openAt) return true
  const u = windowCycle(GUARDIAN_SLAM, age)
  return u >= 0 && u < GUARDIAN_SLAM.openS
}

/** How far it leans over the track (radians, top towards the rider): none until it has risen. */
export function leanTarget(age: number, raise: number): number {
  const risen = smooth(clamp01((age - GUARDIAN_RISE.riseS * 0.5) / GUARDIAN_RISE.riseS))
  return risen * (GUARDIAN_LEAN.rest - GUARDIAN_LEAN.rear * raise)
}

/** Its jaw's opening (radians): ground open between slams, clenched through them. */
export function jawAngle(age: number): number {
  if (age < GUARDIAN_RISE.riseS * GUARDIAN_RISE.openAt) return 0
  const open = 1 - windowAmount(GUARDIAN_SLAM, age)
  const { open: wide, grind, grindHz } = GUARDIAN_JAW
  return open * (wide + grind * Math.sin(age * grindHz * 2 * Math.PI))
}

export interface Point3 {
  x: number
  y: number
  z: number
}

/** A lobbed block's place at `s` (0 thrown … 1 at the rider; past 1 it keeps going). */
export function rubbleAt(out: Point3, from: Point3, to: Point3, s: number): Point3 {
  out.x = from.x + (to.x - from.x) * s
  out.y = from.y + (to.y - from.y) * s + 4 * GUARDIAN_RUBBLE_FLIGHT.arc * s * (1 - s)
  out.z = from.z + (to.z - from.z) * s
  return out
}

/** Sinking into the ground on defeat. */
export function crumbleSink(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 0
  return -GUARDIAN_DEFEAT.sinkDepth * smooth(clamp01((sinceDefeat - GUARDIAN_DEFEAT.breakS) / GUARDIAN_DEFEAT.sinkS))
}

/** Tipping forward as it crumbles. */
export function crumbleTilt(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 0
  return GUARDIAN_DEFEAT.tilt * smooth(clamp01(sinceDefeat / GUARDIAN_DEFEAT.sinkS))
}
