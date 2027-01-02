import { clamp01, smooth, windowCycle, type ExposureWindow } from './bossCycle.hot'
import type { PerchConfig } from './scorpionMotion.hot'

/** The Magma Titan's motion, pure and allocation-free per frame. Local frame: +z faces the rider, +y up, +x its left; feet at y 0. */

/** Every beat it pounds its chest and the plates part on the lava heart (`openS`); the first comes once it has risen. */
export const TITAN_BEAT = {
  first: 2.4,
  period: 5,
  /** The fists pound for this long at the start of the window, then hold the chest open. */
  poundS: 0.6,
  openS: 2.2,
  rampS: 0.3,
} as const
/** Its exposure window alone: passed whole, `TITAN_BEAT` would ship as an object (#3328). */
export const BEAT_WINDOW: ExposureWindow = { first: TITAN_BEAT.first, period: TITAN_BEAT.period, openS: TITAN_BEAT.openS, rampS: TITAN_BEAT.rampS }

/** The bus events level 5's fight waves are `releasedBy` (#2423): `configs/level5.ts` (startup JS) names them as strings, pinned by its test. */
export const TITAN_THROWS = {
  pound: 'titan:pound',
  dive: 'titan:dive',
  /** The tell's lake heaving round the car (#2470): each fountain, the embers flung from the last one. */
  heave: 'titan:heave',
  /** Seconds off a formation's entry, so an ember is there to shoot 0.5 s into the dive, the heave or the open chest. */
  quick: -0.7,
} as const

export const TITAN_RISE = {
  /** More than its ~1400 height: it climbs out of the lava from below. */
  depth: 1500,
  riseS: 0.68,
  /** Its weak points open this far through the climb, once its shoulders stand clear of the hills: in reach within a second (#2292). */
  openShare: 0.7,
  /**
   * Climbing out again mid-fight after the rider's view left it (level 5's turntable, #1101): quicker, so its weak points are
   * back in the frame within a second of it going.
   */
  resurfaceS: 0.65,
  /** Waist-deep in the lava, or deeper (`TITAN_WADE.crownSlope`). */
  wadeDepth: 430,
  /** Its spot follows the rider's look for this share of the climb, while it is all still under the lava: the turntable is turning the car to it (#2470). */
  followShare: 0.4,
} as const

/** The fountains of the tell (#2470): this far down the rider's look, swinging `side` either way of it, so the lake heaves all round the car as it turns. */
export const TITAN_HEAVE = { everyS: 0.25, ahead: 650, side: 260 } as const

/**
 * Wades after the backwards car between beats, faster than it rides (#2470): he grows from his climb to the surge, where he
 * stood still and shrank behind a hill. `ahead` and `side` (+ right) of the rider's look is where he is bound.
 */
export const TITAN_WADE = {
  speed: 115,
  ahead: 1200,
  side: -200,
  /** Nearer the rider or further off its look than this, it dives and climbs out ahead again; no wider than the frame (0.95 rad let the turntable carry him off screen for 2 s, #937). */
  minAhead: 900,
  maxOffAngle: 0.65,
  /** The steepest his crown stands over the rider's eye, as a slope: he wades deeper than that allows, so near him his crown stays under the boss bar and his vents in the middle of the view (#2013). */
  crownSlope: 0.47,
  stride: 260,
  /** Sideways sway and bob per stride. */
  sway: 0.06,
  bob: 30,
} as const

/** Defeat: its glow dies to black, the cracks flash white once, then it bursts and the rest sinks. */
export const TITAN_DEFEAT = {
  darkS: 0.45,
  flashS: 0.35,
  sinkS: 1.6,
  sinkDepth: 900,
} as const

/** Where its break bursts on defeat, in its local frame: chest, shoulders, head. One explosion slot each. */
export const TITAN_BREAK_POINTS: readonly (readonly [number, number, number])[] = [[0, 820, 60], [300, 1050, 0], [-300, 1050, 0], [0, 1200, 30]]

/**
 * Where it climbs out, `[ahead, side]` of the rider: near enough that it fills a third of the view, and left of the rails'
 * line, where the ground between lies under the lake and no hill hides it (#2470).
 */
export const TITAN_PERCH: PerchConfig = {
  slots: [
    [1600, -200],
    [1700, -300],
    [1500, -350],
    [1900, -250],
    [2100, -250],
    [2250, -200],
    [2400, -300],
    [2200, -550],
  ],
  footprint: 300,
  clearance: 50,
}

/** 0 at rest … 1 fist on its chest: two pounds at the start of the window. */
export function poundAmount(t: number): number {
  const u = windowCycle(BEAT_WINDOW, t)
  if (u < 0 || u >= TITAN_BEAT.poundS) return 0
  return Math.sin((u / TITAN_BEAT.poundS) * 2 * Math.PI) ** 2
}

/** Each pound's impact (the fists at the chest), for the thump and trauma. */
export function poundBetween(prev: number, now: number): boolean {
  const a = windowCycle(BEAT_WINDOW, prev)
  const b = windowCycle(BEAT_WINDOW, now)
  const q = TITAN_BEAT.poundS / 4
  return crossedInCycle(a, b, q) || crossedInCycle(a, b, 3 * q)
}

/**
 * Whether a weak point is shut at `t` on the beat (#1059): the heart shows only while the chest is open, and the vents choke
 * shut once the pounding fists have parted it (until the heart is out), so the rider tracks from its shoulders to its chest
 * and back. With both vents out the chest can't close again (#3367): a good player who shot them early had nothing to shoot until
 * the next beat. The crown never shuts.
 */
export function titanShut(id: string, t: number, heartLive: boolean, ventsLive: boolean): boolean {
  const u = windowCycle(BEAT_WINDOW, t)
  if (id === 'heart') return ventsLive && !(u >= 0 && u < TITAN_BEAT.openS)
  if (id === 'crown') return false
  return heartLive && u >= TITAN_BEAT.poundS && u < TITAN_BEAT.openS
}

/** Whether the cycle position passed `at` going from `a` to `b` (b < a: wrapped into a new window). */
function crossedInCycle(a: number, b: number, at: number): boolean {
  return b < a ? b >= at : a < at && b >= at
}

/**
 * The cracks' heat from the boss's hp left (`hpFraction`): 0 = dull orange at full hp, 1 = yellow-hot at 10% and below.
 * Eased so the first hits already show.
 */
export function crackGlow(hpFraction: number): number {
  const t = clamp01((1 - hpFraction) / 0.9)
  return Math.sqrt(t)
}

/**
 * An open weak point's painted lava against the body's (`titanAssets.ts` `uPaint`: the body's 0.6, a shut one's 0.25): never
 * under `min`, so at any crack heat an open vent, heart or crown is the brightest thing on it, pulsing to `max` `hz` times a
 * second so the eye finds it (#1750).
 */
export const TITAN_OPEN_GLOW = { min: 2.5, max: 4, hz: 1.4 } as const

export function openPulse(age: number): number {
  const min = TITAN_OPEN_GLOW.min
  const max = TITAN_OPEN_GLOW.max
  const hz = TITAN_OPEN_GLOW.hz
  return min + (max - min) * (0.5 - 0.5 * Math.cos(age * hz * 2 * Math.PI))
}

/** Multiplies all its glow: 1 while it fights; on defeat down to black, one bright flash of the cracks, then dark as it sinks. */
export function defeatHeat(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 1
  const darkS = TITAN_DEFEAT.darkS
  const flashS = TITAN_DEFEAT.flashS
  if (sinceDefeat < darkS) return 1 - smooth(sinceDefeat / darkS)
  const f = (sinceDefeat - darkS) / flashS
  return f < 1 ? 2.5 * Math.sin(f * Math.PI) : 0
}

/** How far below its wading depth: under the lava at first, climbing out over `riseS` (`resurfaceS` when it climbs out again mid-fight). */
export function riseOffset(age: number, riseS: number = TITAN_RISE.riseS): number {
  const t = smooth(age / riseS)
  return -TITAN_RISE.depth * (1 - t)
}

export function defeatSink(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 0
  const darkS = TITAN_DEFEAT.darkS
  const flashS = TITAN_DEFEAT.flashS
  const sinkS = TITAN_DEFEAT.sinkS
  const sinkDepth = TITAN_DEFEAT.sinkDepth
  return -sinkDepth * smooth((sinceDefeat - darkS - flashS) / sinkS)
}

/**
 * His plunge as his chest shuts (#2511): he goes under for `downS` and drags the lake up into a wall of lava across the rails,
 * `ahead` down the rider's look, and climbs out of it nearer the car as it falls, standing from `standsAt`. Once a fight: the surge comes before the next.
 */
export const TITAN_PLUNGE = {
  /** The wall's window (`windowAmount`): up at once, hanging, then falling as he climbs out. */
  first: TITAN_BEAT.first + TITAN_BEAT.openS,
  period: 60,
  openS: 1.6,
  rampS: 0.25,
  crest: 1000,
  ahead: 1300,
  downS: 0.25,
  /** Boss age. */
  standsAt: 5.4,
} as const

/** On an upright phone he stands further off (`TITAN_PHONE_PERCH`), so the wall goes up behind him, towering, and hangs longer: he stands out against it, and its narrow view changes (#3273). */
export const TITAN_PHONE_PLUNGE = { ...TITAN_PLUNGE, openS: 2.3, crest: 1900, ahead: 2150, standsAt: 6 } as const

/** Where he climbs out of it: nearer, with his heart still over the lake. */
export const TITAN_NEAR_PERCH: PerchConfig = { ...TITAN_PERCH, slots: [[1100, -250]] }
/** An upright phone's: first close, his vents just inside its sides, then further off after the wall, so its narrow view isn't one picture (#3099). */
export const TITAN_PHONE_FIRST_PERCH: PerchConfig = { ...TITAN_PERCH, slots: [[1000, -20], ...TITAN_PERCH.slots] }
export const TITAN_PHONE_PERCH: PerchConfig = { ...TITAN_PERCH, slots: [[1550, 160]] }
/** From there he strides in to the left of an upright view, his chest opening as he comes, so his stand there isn't one held picture (#3273). */
export const TITAN_PHONE_STRIDE = { side: -260, speed: 300 } as const

/**
 * How bright the lake and the rock it lights burn, by his fight: they simmer as he first stands, so he outshines them (#3099), blaze as the wall goes up, go black while he stands with
 * their fire in him, so his cracks and weak points are the brightest thing there, and blaze again under the surge.
 */
export const LAKE_HEAT = { blaze: 7, simmer: 0.6, black: 0.05, tau: 0.35 } as const

export interface Point2 {
  x: number
  z: number
}

/** Moves `out` by `step` towards `to`, stopping there. */
export function wadeStep(out: Point2, to: Point2, step: number): void {
  const dx = to.x - out.x
  const dz = to.z - out.z
  const d = Math.hypot(dx, dz)
  const k = d > step ? step / d : 1
  out.x += dx * k
  out.z += dz * k
}

/** Its stride phase in radians from the distance waded: legs swing and the body sways on it. */
export function strideAngle(distance: number): number {
  return (distance / TITAN_WADE.stride) * Math.PI
}
