import { GUARDIAN_BODY } from './bossBodies'
import { clamp01, smooth, windowAmount, windowCycle, type ExposureWindow } from './bossCycle.hot'

// The Temple Guardian's motion (level 8, #1180), pure: it tears out of the ground, leans over the track, slams its fists
// with its glyphs shut, hurls the rubble they knock loose and wades across the rails from side to side, then crumbles.

/**
 * Its model's scale in the world: it is built ~830 tall and stands ~790; its weak points' radii are sized for it (`bossSpecs.ts`).
 */
export const GUARDIAN_SCALE = 0.95

export const GUARDIAN_RISE = {
  /** More than its ~790 height in the world: it tears out of the ground from below. */
  depth: 850,
  riseS: 0.75,
  /** Its glyphs open once this share of the rise is done (its chest clear of the ground). */
  openAt: 0.65,
  /** The judder of stone grinding up through stone. */
  shudder: 10,
} as const

/**
 * The slam cycle: every `period` s from `first` it raises its fists (`raiseS`), smashes them down (`impactS`) and recovers
 * (`openS`, the window's length): its glyphs shut from `shutS` until they land (#1059), open the rest of the cycle. Shut all slam, a beginner had a second at a time with none of him to shoot (#3278).
 */
export const GUARDIAN_SLAM: ExposureWindow & { tearS: readonly number[]; raiseS: number; shutS: number; impactS: number } = {
  first: 3.4,
  period: 4.5,
  openS: 1.0,
  rampS: 0.2,
  /** Each fist tears a block loose as it goes up. */
  tearS: [0.15, 0.6],
  raiseS: 0.7,
  shutS: 0.5,
  impactS: 0.85,
}
/** Its window alone: passed whole, `GUARDIAN_SLAM` would ship as an object (#3328). */
const SLAM_WINDOW: ExposureWindow = { first: GUARDIAN_SLAM.first, period: GUARDIAN_SLAM.period, openS: GUARDIAN_SLAM.openS, rampS: GUARDIAN_SLAM.rampS }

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

/** Beaten head down (#2004): sinking round the car would bury the rider's eye, so it pulls its head back first, then falls. A miss pulls it back the same way (#3072). */
export const GUARDIAN_THROAT_DEFEAT = {
  /** World units back along the rails: past the car's ride to the results and its face's overhang (`guardianThroat.test.ts`). */
  recoil: 460,
  recoilS: 0.6,
  /** Then it topples back (radians, about its buried base) and sinks over `fallS`. */
  tilt: 0.8,
  sinkDepth: 600,
  fallS: 1.6,
} as const

/** World units back along the rails, `since` s after its defeat or the miss. */
export function throatRecoil(since: number): number {
  return GUARDIAN_THROAT_DEFEAT.recoil * smooth(clamp01(since / GUARDIAN_THROAT_DEFEAT.recoilS))
}

/** 0 to 1, from the end of the recoil. */
export function throatFall(sinceDefeat: number): number {
  return smooth(clamp01((sinceDefeat - GUARDIAN_THROAT_DEFEAT.recoilS) / GUARDIAN_THROAT_DEFEAT.fallS))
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

/** Below the ground at first, tearing up through it over `riseS`, juddering until it is out. */
export function riseOffset(age: number): number {
  const t = clamp01(age / GUARDIAN_RISE.riseS)
  return GUARDIAN_RISE.depth * (smooth(t) - 1) + Math.sin(age * 47) * GUARDIAN_RISE.shudder * (1 - t)
}

/** Its fists: 0 at rest, 1 raised over its head, below 0 smashed into the ground at the impact. */
export function slamRaise(age: number): number {
  const u = windowCycle(SLAM_WINDOW, age)
  if (u < 0 || u >= GUARDIAN_SLAM.openS) return 0
  if (u < GUARDIAN_SLAM.raiseS) return smooth(u / GUARDIAN_SLAM.raiseS)
  if (u < GUARDIAN_SLAM.impactS) return 1 - 1.2 * smooth((u - GUARDIAN_SLAM.raiseS) / (GUARDIAN_SLAM.impactS - GUARDIAN_SLAM.raiseS))
  return -0.2 * (1 - smooth((u - GUARDIAN_SLAM.impactS) / (GUARDIAN_SLAM.openS - GUARDIAN_SLAM.impactS)))
}

/** Whether `at` s into a slam fell between `prev` and `now` (its clock). */
export function slamMomentBetween(prev: number, now: number, at: number): boolean {
  const a = windowCycle(SLAM_WINDOW, prev)
  const b = windowCycle(SLAM_WINDOW, now)
  return b < a ? b >= at : a < at && b >= at
}

export const buried = (age: number) => age < GUARDIAN_RISE.riseS * GUARDIAN_RISE.openAt

/** Every glyph is shut while it is still tearing out of the ground and as its fists come down (#1059). */
export function guardianShut(age: number): boolean {
  if (buried(age)) return true
  const u = windowCycle(SLAM_WINDOW, age)
  return u >= GUARDIAN_SLAM.shutS && u < GUARDIAN_SLAM.impactS
}

/** After dark one glyph of a pair is open and the other a cold false one, dealt anew every `beatS` (#2952); `deal` repeats a side at times, so the rider has to look. */
export const GUARDIAN_NIGHT = { label: 'Only One Burns True!', beatS: 1.1, deal: [0, 1, 0, 0, 1, 1, 0, 1] } as const

/** Whether glyph `i` (left 0, right 1 of its pair) is the true one, `age` s into the fight. */
export function burnsTrue(i: number, age: number): boolean {
  const beatS = GUARDIAN_NIGHT.beatS
  const deal = GUARDIAN_NIGHT.deal
  return deal[Math.floor(age / beatS) % deal.length] === i % 2
}

export function falseGlow(age: number): number {
  return 0.5 + 0.3 * Math.sin(age * 23) + 0.2 * Math.sin(age * 37)
}

/** How far it leans over the track (radians, top towards the rider): none until it has risen. */
export function leanTarget(age: number, raise: number): number {
  const risen = smooth(clamp01((age - GUARDIAN_RISE.riseS * 0.5) / GUARDIAN_RISE.riseS))
  return risen * (GUARDIAN_LEAN.rest - GUARDIAN_LEAN.rear * raise)
}

/** Its jaw's opening (radians): ground open between slams, clenched through them. */
export function jawAngle(age: number): number {
  if (buried(age)) return 0
  const open = 1 - windowAmount(SLAM_WINDOW, age)
  return open * (GUARDIAN_JAW.open + GUARDIAN_JAW.grind * Math.sin(age * GUARDIAN_JAW.grindHz * 2 * Math.PI))
}

/** Sinking into the ground on defeat. */
export function crumbleSink(sinceDefeat: number): number {
  return -GUARDIAN_DEFEAT.sinkDepth * smooth(clamp01((sinceDefeat - GUARDIAN_DEFEAT.breakS) / GUARDIAN_DEFEAT.sinkS))
}

/** Tipping forward as it crumbles. */
export function crumbleTilt(sinceDefeat: number): number {
  return GUARDIAN_DEFEAT.tilt * smooth(clamp01(sinceDefeat / GUARDIAN_DEFEAT.sinkS))
}

/**
 * It fights across the valley (#2507): out of the ground on its first bank, over the rails to its second once its chest breaks,
 * back and nearer once an eye does (which side is which depends on the screen, `GUARDIAN_BANKS`), each at the latest after a
 * slam there (`GUARDIAN_STANCES`), so the picture turns over for a slow player too. Swallowed (#1419): its eyes broken, it
 * lunges head first across the rails (`guardianThroat.ts`), its jaw dropped and its throat open, its heart in the back of it.
 * Its heart unbroken as the car reaches it, it pulls its head back along the rails and holds it there, throat open (#3072). A slow
 * rider's eyes still unbroken a slam into its last bank, it lunges over the rails back there (`loom`), its eyes over its open
 * jaws, and crashes down on them as its eyes break or half way (`recoiled`), so the car rides at its whole face to the run's end (#3096).
 * A chest glyph still unbroken, it looms on until that breaks: crashed down, its chest is under the ground (#3114).
 * Pulled back with only its heart left, it heaves its head at the car again (`surge`, #3333); an eye unbroken, it stays back, where an upright phone's frame holds both.
 */
export type GuardianStance = 'first' | 'wade' | 'second' | 'return' | 'near' | 'dive' | 'lowered' | 'recoiled' | 'loom' | 'loomed' | 'surge'
export type GuardianBank = 'first' | 'second' | 'near'
export type GuardianPlace = GuardianBank | 'throat' | 'back' | 'over' | 'close'

/** On a wide view, its short frame, he stands this deep in the ground while his chest is whole: his crown under the top edge, his chest glyphs clear of the ground (#3144). */
export const GUARDIAN_WIDE_SINK = 110

/** Between slams on a bank he holds the fist on the rails' side reared this far (as `slamRaise`), its outline against the sky (#3144). */
export const GUARDIAN_REAR = { raise: 1, tau: 0.35 } as const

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
  /** Its slam clock starts this far on where it wades to, so it slams soon after it gets there. */
  slamLead: 1.8,
} as const

/** The time its slams run on (`GUARDIAN_SLAM`), `since` s into a stance: from its burial in the first alone, already risen in the rest. */
export function slamClock(stance: GuardianStance, since: number): number {
  if (stance === 'first') return since
  return since + (stance === 'second' || stance === 'near' ? GUARDIAN_WADE.slamLead : GUARDIAN_RISE.riseS)
}

/** The height of its base on a bank: on the ground until its chest breaks, then sunk to `eyesY`. */
export function footing(broken: number, ground: number, eyesY: number): number {
  return broken < 2 ? ground : eyesY
}

/** Where it stands on a bank along the rails: the bank's `x` (an upright phone's `narrowX`), or further on to stay `keepAway` ahead of the car at `carX`. */
export function bankX(bank: { x: number; narrowX: number }, carX: number, narrow: boolean): number {
  return Math.min(narrow ? bank.narrowX : bank.x, carX - GUARDIAN_WADE.keepAway)
}

/** Where it stands on a bank across the rails, which run at `railZ`. */
export function bankZ(bank: { side: number; narrow: number }, railZ: number, narrow: boolean): number {
  return railZ + (narrow ? bank.narrow : bank.side)
}

/** Whether a stride of a wade landed between `prev` and `now` (s into it; a `prev` before it began counts as its start). */
export function footfallBetween(prev: number, now: number): boolean {
  return Math.floor((now / GUARDIAN_WADE.seconds) * GUARDIAN_WADE.strides) > Math.floor((Math.max(prev, 0) / GUARDIAN_WADE.seconds) * GUARDIAN_WADE.strides)
}

export const GUARDIAN_DIVE = {
  /** Its lunge onto the rails; its heart opens this share of the way, its throat already to the rider. */
  lungeS: 0.9,
  heartAt: 0.4,
  /** World units its head heaves up in the lunge before it crashes down. */
  heave: 90,
  /**
   * With the car nearer its heart than this (arc), too late to lie down in front of it (the lunge done short of its lips at the
   * finale's 51 a second): it looms further back.
   */
  lateAhead: 210,
  /** Its heart unbroken with the car this far short of it (a miss), it pulls its head back off the car (`throatRecoil`). */
  recoilAhead: 30,
  /** Its jaw while its head is down: dropped and swung open, clear under the throat's floor. */
  jawDrop: 60,
  jawOpen: 0.3,
} as const

/** The heart's place in the spec's weak points (`guardianMotion.test.ts` holds it). */
export const HEART_AT = 4

/** Its head across the rails: how far `back` along them from its throat's place, `up` off it, and `side` to their left (negative: right; 0 on an upright phone, its frame too narrow), world units. */
export const GUARDIAN_HEAD_AT = {
  throat: { back: 0, up: 0, side: 0 },
  back: { back: GUARDIAN_THROAT_DEFEAT.recoil, up: 0, side: 0 },
  over: { back: GUARDIAN_THROAT_DEFEAT.recoil, up: 140, side: -160 },
  close: { back: 385, up: 0, side: 130 },
} as const

/**
 * Each stance: where it stands or is on its way to, and the stance after it `afterS` s on, or as soon as `broken` of its glyphs
 * are (`loomed` waits for its chest and `recoiled` for its eyes too, `nextStance`). It holds a bank just past its slam there (`slamClock`) at the most, and lunges off the last slam's impact (`near`), so its glyphs are shut for under a second.
 */
export const GUARDIAN_STANCES: Record<GuardianStance, { place: GuardianPlace; next?: GuardianStance; afterS?: number; broken?: number }> = {
  first: { place: 'first', next: 'wade', afterS: 4.5, broken: 2 },
  wade: { place: 'second', next: 'second', afterS: GUARDIAN_WADE.seconds },
  second: { place: 'second', next: 'return', afterS: 2.7, broken: 3 },
  return: { place: 'near', next: 'near', afterS: GUARDIAN_WADE.seconds },
  near: { place: 'near', next: 'loom', afterS: 2.5 },
  dive: { place: 'throat', next: 'lowered', afterS: GUARDIAN_DIVE.lungeS },
  lowered: { place: 'throat' },
  recoiled: { place: 'back', next: 'surge', afterS: 2.2 },
  surge: { place: 'close' },
  loom: { place: 'over', next: 'loomed', afterS: GUARDIAN_DIVE.lungeS },
  loomed: { place: 'over', next: 'recoiled', afterS: 2.4, broken: HEART_AT },
}

/** Its stance after this frame: `since` s in `stance`, `broken` of its glyphs gone, the car at arc `rideS` against its throat's heart. */
export function nextStance(stance: GuardianStance, since: number, broken: number, rideS: number, heartS: number): GuardianStance {
  const { place, next = stance, afterS = Infinity, broken: enough = Infinity } = GUARDIAN_STANCES[stance]
  const ahead = heartS - rideS
  if (stance === 'lowered') return ahead <= GUARDIAN_DIVE.recoilAhead ? 'recoiled' : stance
  if ((stance === 'loomed' && broken < 2) || (stance === 'recoiled' && broken < HEART_AT)) return stance
  if (!(place in GUARDIAN_HEAD_AT)) {
    if (ahead <= GUARDIAN_DIVE.lateAhead) return 'loom'
    if (broken >= HEART_AT) return 'dive'
  }
  return since >= afterS || broken >= enough ? next : stance
}

/** Where it breaks with its head down, once pulled back: by its ear spools, framing its face rather than hiding it. */
export const GUARDIAN_THROAT_BREAK_POINTS: readonly (readonly [number, number, number])[] = [
  [-230, 560, 60],
  [230, 560, 60],
]
