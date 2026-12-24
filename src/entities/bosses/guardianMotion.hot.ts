import { GUARDIAN_BODY } from './bossBodies'
import { clamp01, inWindow, smooth, windowAmount, windowCycle, type ExposureWindow } from './bossCycle.hot'

// The Temple Guardian's motion (level 8, #1180), pure: it tears out of the ground, leans over the track, slams its fists
// with its glyphs shut, hurls the rubble they knock loose and wades across the rails from side to side, then crumbles.

/**
 * Its model's scale in the world: it is built ~830 tall and stands ~790; its weak points' radii are sized for it (`bossSpecs.ts`).
 */
export const GUARDIAN_SCALE = 0.95

export const GUARDIAN_RISE = {
  /** More than its ~790 height in the world: it tears out of the ground from below, and sinks as deep to change place. */
  depth: 850,
  riseS: 1.05,
  /** Its glyphs open once this share of the rise is done (its chest clear of the ground). */
  openAt: 0.7,
  /** The judder of stone grinding up through stone. */
  shudder: 10,
} as const

/**
 * The slam cycle: every `period` s from `first` it raises its fists (`raiseS`), smashes them down (`impactS`) and recovers
 * (`openS`, the window's length): its glyphs shut for the whole slam (#1059), open the rest of the cycle.
 */
export const GUARDIAN_SLAM: ExposureWindow & { tearS: readonly number[]; raiseS: number; impactS: number } = {
  first: 3.6,
  period: 4.5,
  openS: 1.0,
  rampS: 0.2,
  /** Each fist tears a block loose as it goes up. */
  tearS: [0.15, 0.6],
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

/** Whether `at` s into a slam fell between `prev` and `now` (its clock). */
export function slamMomentBetween(prev: number, now: number, at: number): boolean {
  const a = windowCycle(GUARDIAN_SLAM, prev)
  const b = windowCycle(GUARDIAN_SLAM, now)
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
 * It fights across the valley (#2507): out of the ground on the left of the rails, over them to the right once its chest breaks,
 * back and nearer once an eye does, each at the latest after a slam (`GUARDIAN_WADE.holdS`), so the picture turns over for a
 * slow player too. Swallowed (#1419): its eyes broken, it lunges head first across the rails (`guardianThroat.ts`), its jaw
 * dropped and its throat open, its heart in the back of it. Unbroken when the car is about to reach it, it sinks away and rears
 * up at its site for the last of the fight.
 */
export type GuardianStance = 'left' | 'wade' | 'right' | 'return' | 'near' | 'dive' | 'lowered' | 'rear' | 'reared'
export type GuardianBank = 'left' | 'right' | 'near'
export type GuardianPlace = GuardianBank | 'site' | 'throat'

/** Where a stance stands, or is on its way to. */
export function stancePlace(stance: GuardianStance): GuardianPlace {
  switch (stance) {
    case 'left': return 'left'
    case 'wade': case 'right': return 'right'
    case 'return': case 'near': return 'near'
    case 'dive': case 'lowered': return 'throat'
    default: return 'site'
  }
}

/** Its wade over the rails from bank to bank: `strides` footfalls in `seconds`, its glyphs open all the way. */
export const GUARDIAN_WADE = {
  seconds: 1.4,
  strides: 2,
  /** World units it heaves up in a stride, and radians it rolls and swings its arms. */
  heave: 45,
  roll: 0.09,
  swing: 0.6,
  /** It gives ground to a car this near, its glyphs still in the frame. */
  keepAway: 560,
  /** How long it holds a bank at the most: just past the slam there (`slamClock`). */
  holdS: { left: 4.7, right: 2.7 },
  /** Its slam clock starts this far on where it wades to, so it slams soon after it gets there. */
  slamLead: 2,
} as const

/** The time its slams run on (`GUARDIAN_SLAM`), `since` s into a stance. */
export function slamClock(stance: GuardianStance, since: number): number {
  return stance === 'right' || stance === 'near' ? since + GUARDIAN_WADE.slamLead : since
}

export function guardianWading(stance: GuardianStance): boolean {
  return stance === 'wade' || stance === 'return'
}

/** Whether a stride of a wade landed between `prev` and `now` (s into it). */
export function footfallBetween(prev: number, now: number): boolean {
  const { seconds, strides } = GUARDIAN_WADE
  return Math.floor((now / seconds) * strides) > Math.floor((prev / seconds) * strides)
}

export const GUARDIAN_DIVE = {
  /** Its lunge onto the rails. */
  lungeS: 0.9,
  /** World units its head heaves up in the lunge before it crashes down. */
  heave: 90,
  /** A miss: it sinks away in `sinkS` and tears up at its site in `riseS`. */
  sinkS: 0.6,
  riseS: 0.9,
  /**
   * With the car nearer its heart than this (arc), too late to lie down in front of it (the lunge done short of its lips at the
   * finale's 51 a second) and too near to keep its eyes in the frame, it backs off to its site, its heart on its brow.
   */
  lateAhead: 210,
  /** Its heart unbroken with the car this far short of it, it sinks away and rears up at its site (a miss). */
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

/** Its stance after this frame: `since` s in `stance`, its glyphs broken so far, the car at arc `rideS` against its throat's heart. */
export function nextStance(stance: GuardianStance, since: number, broken: number, rideS: number, heartS: number): GuardianStance {
  const { sinkS, riseS, lungeS, lateAhead, rearAhead } = GUARDIAN_DIVE
  const { seconds, holdS } = GUARDIAN_WADE
  switch (stance) {
    case 'dive':
      return since >= lungeS ? 'lowered' : 'dive'
    case 'lowered':
      return rideS >= heartS - rearAhead ? 'rear' : 'lowered'
    case 'rear':
      return since >= sinkS + riseS ? 'reared' : 'rear'
    case 'reared':
      return stance
  }
  if (rideS >= heartS - lateAhead) return 'rear'
  if (broken >= 4) return 'dive'
  switch (stance) {
    case 'left':
      return broken >= 2 || since >= holdS.left ? 'wade' : 'left'
    case 'right':
      return broken >= 3 || since >= holdS.right ? 'return' : 'right'
    case 'wade':
      return since >= seconds ? 'right' : 'wade'
    case 'return':
      return since >= seconds ? 'near' : 'return'
    default:
      return stance
  }
}

/** Whether it has sunk out of sight on a miss and comes up at (or stands at) its site. */
export function rearSwapped(stance: GuardianStance, since: number): boolean {
  return stance === 'reared' || (stance === 'rear' && since >= GUARDIAN_DIVE.sinkS)
}

/** Its height through a rear: sinking where it was, then tearing up, juddering, at its site. */
export function rearOffset(stance: GuardianStance, since: number): number {
  if (stance !== 'rear') return 0
  const { sinkS, riseS } = GUARDIAN_DIVE
  if (since < sinkS) return -GUARDIAN_RISE.depth * smooth(since / sinkS)
  return tearUp(clamp01((since - sinkS) / riseS), since)
}

/** Where it breaks with its head down, once pulled back: by its ear spools, framing its face rather than hiding it. */
export const GUARDIAN_THROAT_BREAK_POINTS: readonly (readonly [number, number, number])[] = [
  [-230, 560, 60],
  [230, 560, 60],
]
