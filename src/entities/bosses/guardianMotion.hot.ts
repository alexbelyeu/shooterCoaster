import { GUARDIAN_BODY } from './bossBodies'
import { clamp01, inWindow, smooth, windowAmount, windowCycle, type ExposureWindow } from './bossCycle.hot'

// The Temple Guardian's motion (level 8, #1180), pure: it tears out of the ground, leans over the track, slams its fists
// with its glyphs shut and hurls the rubble they knock loose, then crumbles.

/**
 * Its model's scale in the world: 1.4 km to 2.1 km ahead of the rider through the fight (`GUARDIAN_SITE`), it is built
 * ~830 tall and stands ~790, its head under the HUD to the run's end; its weak points' radii are sized for it (`bossSpecs.ts`).
 */
export const GUARDIAN_SCALE = 0.95

export const GUARDIAN_RISE = {
  /** More than its ~790 height in the world: it tears out of the ground from below, and sinks as deep to change place. */
  depth: 850,
  riseS: 2,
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
  first: 3.6,
  period: 4.5,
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

/** Beaten head down (#2004): sinking round the car would bury the rider's eye, so it pulls its head back first, then falls. */
export const GUARDIAN_THROAT_DEFEAT = {
  /** World units back along the rails: past the car's ride to the results and its face's overhang (`guardianThroat.test.ts`). */
  recoil: 460,
  recoilS: 0.6,
  /** Then it topples back (radians, about its buried base) and sinks over `fallS`. */
  tilt: 0.8,
  sinkDepth: 600,
  fallS: 1.6,
} as const

/** World units. */
export function throatRecoil(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 0
  return GUARDIAN_THROAT_DEFEAT.recoil * smooth(clamp01(sinceDefeat / GUARDIAN_THROAT_DEFEAT.recoilS))
}

/** 0 to 1, from the end of the recoil. */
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

/** Head down, behind it (negative): it lands a few hundred units ahead, so a cloud short of it would fill the view. */
export const GUARDIAN_THROAT_DUST_ALONG: readonly number[] = [-0.3, -0.7]

/** Its own bursts at once on defeat, for the effects pool (`deathStyles.test.ts`). */
export const GUARDIAN_DEFEAT_BURSTS = GUARDIAN_BREAK_POINTS.length + GUARDIAN_DUST_ALONG.length

/** Its height as it tears up out of the ground, `t` of the way (0 to 1) at `clock` s, juddering until it is out. */
function tearUp(t: number, clock: number): number {
  const { depth, shudder } = GUARDIAN_RISE
  return depth * (smooth(t) - 1) + Math.sin(clock * 47) * shudder * (1 - t)
}

/** Below the ground at first, tearing up through it over `riseS`. */
export function riseOffset(age: number): number {
  return tearUp(clamp01(age / GUARDIAN_RISE.riseS), age)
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

const buried = (age: number) => age < GUARDIAN_RISE.riseS * GUARDIAN_RISE.openAt

/** Every glyph is shut while it is still tearing out of the ground and through each slam (#1059). */
export function guardianShut(age: number): boolean {
  if (buried(age)) return true
  return inWindow(GUARDIAN_SLAM, age)
}

/** How far it leans over the track (radians, top towards the rider): none until it has risen. */
export function leanTarget(age: number, raise: number): number {
  const risen = smooth(clamp01((age - GUARDIAN_RISE.riseS * 0.5) / GUARDIAN_RISE.riseS))
  return risen * (GUARDIAN_LEAN.rest - GUARDIAN_LEAN.rear * raise)
}

/** Its jaw's opening (radians): ground open between slams, clenched through them. */
export function jawAngle(age: number): number {
  if (buried(age)) return 0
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
 * It comes for the rider (#2289): its chest broken, it wades under the ground and tears up again at half the distance
 * (`GUARDIAN_NEAR`) for its eyes. Swallowed (#1419): once they break it sinks where it stands and tears up head
 * first across the rails (`guardianThroat.ts`), its jaw dropped and its throat open, its heart open in the back of it.
 * Unbroken when the car is about to reach it, it sinks away and rears up at its site for the last of the fight.
 */
export type GuardianStance = 'stand' | 'wade' | 'near' | 'dive' | 'lowered' | 'rear' | 'reared'
export type GuardianPlace = 'site' | 'near' | 'throat'

/** Where a stance stands, once `stanceSwapped`. */
export function stancePlace(stance: GuardianStance): GuardianPlace {
  if (stance === 'wade' || stance === 'near') return 'near'
  return stance === 'dive' || stance === 'lowered' ? 'throat' : 'site'
}

export const GUARDIAN_DIVE = {
  sinkS: 0.6,
  riseS: 0.9,
  /**
   * Its eyes broken with the car nearer its heart than this (arc), too late to lie down in front of it (the dive done short
   * of its lips at the finale's 51 a second), it fights on standing at its site, its heart on its brow. Its chest broken
   * this late, it never wades in.
   */
  lateAhead: 260,
  /** Its eyes unbroken with the car this far short of its heart, it backs off to its site: nearer, they'd leave the frame. */
  nearAhead: 190,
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
  const { sinkS, riseS, lateAhead, nearAhead, rearAhead } = GUARDIAN_DIVE
  const done = since >= sinkS + riseS
  const late = rideS >= heartS - lateAhead
  switch (stance) {
    case 'stand':
      if (late) return phase >= 2 ? 'reared' : 'stand'
      return phase >= 1 ? 'wade' : 'stand'
    case 'wade':
      return done ? 'near' : 'wade'
    case 'near':
      if (phase >= 2) return late ? 'rear' : 'dive'
      return rideS >= heartS - nearAhead ? 'rear' : 'near'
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

/** Whether it is changing place: sinking, then tearing up. */
export function stanceMoving(stance: GuardianStance): boolean {
  return stance === 'wade' || stance === 'dive' || stance === 'rear'
}

/** Whether it has sunk out of sight and comes up in (or stands at) its stance's place. */
export function stanceSwapped(stance: GuardianStance, since: number): boolean {
  return !stanceMoving(stance) || since >= GUARDIAN_DIVE.sinkS
}

/** Its height through a wade, a dive or a rear: sinking where it was, then tearing up, juddering, where it goes. */
export function stanceOffset(stance: GuardianStance, since: number): number {
  if (!stanceMoving(stance)) return 0
  const { sinkS, riseS } = GUARDIAN_DIVE
  if (since < sinkS) return -GUARDIAN_RISE.depth * smooth(since / sinkS)
  return tearUp(clamp01((since - sinkS) / riseS), since)
}

/** Where it breaks with its head down, once pulled back: by its ear spools, framing its face rather than hiding it. */
export const GUARDIAN_THROAT_BREAK_POINTS: readonly (readonly [number, number, number])[] = [
  [-230, 560, 60],
  [230, 560, 60],
]
