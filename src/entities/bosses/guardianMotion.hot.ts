import { GUARDIAN_BODY } from './bossBodies'
import { clamp01, smooth, windowAmount, windowCycle, type ExposureWindow } from './bossCycle.hot'

// The Temple Guardian's motion (level 8, #1180), pure: it tears out of the ground, leans over the track, slams its fists
// with its glyphs shut and hurls the rubble they knock loose, then crumbles.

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
  openAt: 0.6,
  /** The judder of stone grinding up through stone. */
  shudder: 10,
} as const

/**
 * The slam cycle: every `period` s from `first` it raises its fists (`raiseS`), smashes them down (`impactS`) and recovers
 * (`openS`, the window's length): its glyphs shut for the whole slam (#1059), open the rest of the cycle.
 */
export const GUARDIAN_SLAM: ExposureWindow & { raiseS: number; impactS: number } = {
  first: 3.2,
  period: 5.4,
  openS: 1.0,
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

/**
 * Beaten with its head down across the rails (#2004): sinking or tipping forward there would bury the car riding in its
 * throat, so it wrenches its head back along the rails, out from round the car, then topples back, away from the rider, and
 * sinks, in view to the results (`BossSpec.endsRun`, `BOSS_KILL_HOLD_SECONDS` after the kill).
 */
export const GUARDIAN_THROAT_DEFEAT = {
  /**
   * World units it pulls its head back along the rails over `recoilS`: the throat's length, the car's ride on to the results
   * and its face's overhang past its lips, with room over (`guardianThroat.test.ts` holds the rider's eye out of its stone).
   */
  recoil: 460,
  recoilS: 0.6,
  /** Then it topples back (radians, about its buried base) and sinks over `fallS`. */
  tilt: 0.8,
  sinkDepth: 600,
  fallS: 1.6,
} as const

/** How far back along the rails its head has pulled, world units, `sinceDefeat` s after it was beaten head down. */
export function throatRecoil(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 0
  return GUARDIAN_THROAT_DEFEAT.recoil * smooth(clamp01(sinceDefeat / GUARDIAN_THROAT_DEFEAT.recoilS))
}

/** Its topple back and sink once its head is clear of the car, 0 to 1. */
export function throatFall(sinceDefeat: number): number {
  const { recoilS, fallS } = GUARDIAN_THROAT_DEFEAT
  return smooth(clamp01((sinceDefeat - recoilS) / fallS))
}

/** Where it breaks, in its local frame: its head and its chest, each a burst of blocks and moss. */
export const GUARDIAN_BREAK_POINTS: readonly (readonly [number, number, number])[] = [
  [0, GUARDIAN_BODY.head[1], 120],
  [0, 230, 140],
]

/** Where the dust clouds burst, as shares of the way from it to the rider: the last one on the ride. */
export const GUARDIAN_DUST_ALONG: readonly number[] = [0.55, 0.92]

/**
 * The same with its head pulled back off the rails, a few hundred units ahead (#2004): behind it (negative, past it from the
 * rider), so it falls against the dust; a cloud between it and the rider that near would fill the view and hide it. As
 * many as `GUARDIAN_DUST_ALONG` (the pool's count).
 */
export const GUARDIAN_THROAT_DUST_ALONG: readonly number[] = [-0.3, -0.7]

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

/**
 * Swallowed (#1419): once its eyes break it sinks where it stands and tears up head
 * first across the rails (`guardianThroat.ts`), its jaw dropped and its throat open, its heart open in the back of it.
 * Unbroken when the car is about to reach it, it sinks away and rears up at its site for the last of the fight.
 */
export type GuardianStance = 'stand' | 'dive' | 'lowered' | 'rear' | 'reared'

export const GUARDIAN_DIVE = {
  sinkS: 0.6,
  riseS: 0.9,
  /** Its crown is ~400 over the rails while its head is down: deep enough to bury it whole. */
  depth: 850,
  shudder: 10,
  /**
   * Its eyes broken with the car nearer its heart than this (arc), too late to lie down in front of it (the dive done short
   * of its lips at the finale's 51 a second), it fights on standing, its heart on its brow.
   */
  lateAhead: 300,
  /** Unbroken with the car this far short of its heart, it sinks away and rears up at its site (a miss). */
  rearAhead: 30,
  /** Its jaw while its head is down: dropped and swung open, clear under the throat's floor. */
  jawDrop: 60,
  jawOpen: 0.3,
} as const


/** True while its heart sits on its brow: reared, or rearing with its head no longer down across the rails. */
export function heartOnBrow(stance: GuardianStance, down: boolean): boolean {
  return stance === 'reared' || (stance === 'rear' && !down)
}

/**
 * Its heart's hit radius, as drawn: small in the back of its throat, and the old brow glyph's size on its brow once it has
 * reared up (a miss, a late eye break, a track with no throat: Boss Rush and the Grand Tour fight it reared from the start).
 */
export const GUARDIAN_HEART_RADIUS = { throat: 30, brow: 75 } as const

/** The heart's place in the spec's weak points (`guardianMotion.test.ts` holds it). */
export const HEART_AT = 4

/** Its heart's hit radius this frame (`GUARDIAN_HEART_RADIUS`). */
export function heartRadius(stance: GuardianStance, down: boolean): number {
  return heartOnBrow(stance, down) ? GUARDIAN_HEART_RADIUS.brow : GUARDIAN_HEART_RADIUS.throat
}

/** Its stance after this frame: `since` s in `stance`, the fight's `phase`, the car at arc `rideS` against its throat's. */
export function nextStance(stance: GuardianStance, since: number, phase: number, rideS: number, mouthS: number, heartS: number): GuardianStance {
  const { sinkS, riseS, lateAhead, rearAhead } = GUARDIAN_DIVE
  const done = since >= sinkS + riseS
  switch (stance) {
    case 'stand':
      if (phase >= 2 && rideS >= heartS - lateAhead) return 'reared'
      return phase >= 2 && rideS < heartS - lateAhead ? 'dive' : 'stand'
    case 'dive':
      return done ? 'lowered' : 'dive'
    case 'lowered':
      return rideS >= heartS - rearAhead ? 'rear' : 'lowered'
    case 'rear':
      return done ? 'reared' : 'rear'
    default:
      return stance
  }
}

/** Whether a dive or a rear has sunk out of sight and comes up in its new place. */
export function stanceSwapped(stance: GuardianStance, since: number): boolean {
  if (stance === 'dive' || stance === 'rear') return since >= GUARDIAN_DIVE.sinkS
  return stance === 'lowered' || stance === 'reared'
}

/** Its height through a dive or a rear: sinking where it was, then tearing up, juddering, where it goes. */
export function stanceOffset(stance: GuardianStance, since: number): number {
  if (stance !== 'dive' && stance !== 'rear') return 0
  const { sinkS, riseS, depth, shudder } = GUARDIAN_DIVE
  if (since < sinkS) return -depth * smooth(since / sinkS)
  const t = clamp01((since - sinkS) / riseS)
  return -depth * (1 - smooth(t)) + (t < 1 ? Math.sin(since * 47) * shudder * (1 - t) : 0)
}

/**
 * Where it breaks with its head down, as it has pulled it back off the rails (`GUARDIAN_THROAT_DEFEAT.recoilS`, #2004): out
 * through the sides of its head, by its ear spools, so the bursts frame its face rather than hide it.
 */
export const GUARDIAN_THROAT_BREAK_POINTS: readonly (readonly [number, number, number])[] = [
  [-230, 560, 60],
  [230, 560, 60],
]
