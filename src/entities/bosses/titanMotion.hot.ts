import { clamp01, smooth, windowCycle } from './bossCycle.hot'
import { perchClear, type PerchConfig, type PerchInput } from './scorpionMotion.hot'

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

/**
 * The bus events that throw company out of him (#2423), the `releasedBy` of level 5's fight waves: each pound of his fists,
 * and every frame from his dive on. `LevelRegistry` (startup JS) names them as strings; a test pins them to these.
 */
export const TITAN_THROWS = {
  pound: 'titan:pound',
  dive: 'titan:dive',
  /** Quicker than a formation's own entry: the first ember is there to shoot 0.5 s into the dive, while he is under the lava. */
  diveExtra: -0.7,
} as const

export const TITAN_RISE = {
  /** More than its ~1400 height: it climbs out of the lava from below. */
  depth: 1500,
  riseS: 1,
  /** Its weak points open this far through the climb, once its shoulders stand clear of the hills: in reach within a second (#2292). */
  openShare: 0.7,
  /**
   * Climbing out again mid-fight after the rider's view left it (level 5's turntable, #1101): quicker, so its weak points are
   * back in the frame within a second of it going.
   */
  resurfaceS: 0.9,
  /** Waist-deep in the lava (and on the rock once it wades out), so its vents stand in the middle half of the view (#2013). */
  wadeDepth: 430,
} as const

/** Wades after the rider once behind, 0.5 rad off its look (0.95 left it a third of the frame off, #2013), or held `holdS`. */
export const TITAN_WADE = {
  holdS: 8,
  speed: 650,
  stride: 260,
  minAhead: 1400,
  maxOffAngle: 0.5,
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

/** Where it stands when no lava river is in view: `[ahead, side]` of the rider, as far and as central as `RIVER_SPOT` (#2013). */
export const TITAN_PERCH: PerchConfig = {
  slots: [
    [2100, 250],
    [2250, 200],
    [2000, 400],
    [2400, 300],
    [1900, 250],
    [2200, 550],
    [2550, 250],
    [2050, 650],
  ],
  footprint: 300,
  clearance: 50,
}

/** Rise spots on the lava rivers this far ahead of the rider, at most `maxOff` rad off its heading: mid-frame (#2013). */
export const RIVER_SPOT = {
  minAhead: 1700,
  maxAhead: 2700,
  ideal: 2100,
  maxOff: 0.4,
} as const

/** 0 at rest … 1 fist on its chest: two pounds at the start of the window. */
export function poundAmount(t: number): number {
  const u = windowCycle(TITAN_BEAT, t)
  if (u < 0 || u >= TITAN_BEAT.poundS) return 0
  return Math.sin((u / TITAN_BEAT.poundS) * 2 * Math.PI) ** 2
}

/** Each pound's impact (the fists at the chest), for the thump and trauma. */
export function poundBetween(prev: number, now: number): boolean {
  const a = windowCycle(TITAN_BEAT, prev)
  const b = windowCycle(TITAN_BEAT, now)
  const q = TITAN_BEAT.poundS / 4
  return crossedInCycle(a, b, q) || crossedInCycle(a, b, 3 * q)
}

/**
 * Whether a weak point is shut at `t` on the beat (#1059): the heart shows only while the chest is open, and the vents choke
 * shut once the pounding fists have parted it (until the heart is out), so the rider tracks from its shoulders to its chest
 * and back. The crown never shuts.
 */
export function titanShut(id: string, t: number, heartLive: boolean): boolean {
  const u = windowCycle(TITAN_BEAT, t)
  if (id === 'heart') return !(u >= 0 && u < TITAN_BEAT.openS)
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
  const { min, max, hz } = TITAN_OPEN_GLOW
  return min + (max - min) * (0.5 - 0.5 * Math.cos(age * hz * 2 * Math.PI))
}

/** Multiplies all its glow: 1 while it fights; on defeat down to black, one bright flash of the cracks, then dark as it sinks. */
export function defeatHeat(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 1
  const { darkS, flashS } = TITAN_DEFEAT
  if (sinceDefeat < darkS) return 1 - smooth(sinceDefeat / darkS)
  const f = (sinceDefeat - darkS) / flashS
  return f < 1 ? 2.5 * Math.sin(f * Math.PI) : 0
}

/** Below the lava at first, climbing out over `riseS` (`resurfaceS` when it climbs out again mid-fight). */
export function riseOffset(age: number, riseS: number = TITAN_RISE.riseS): number {
  const t = smooth(age / riseS)
  return -TITAN_RISE.depth * (1 - t) - TITAN_RISE.wadeDepth
}

export function defeatSink(sinceDefeat: number): number {
  if (sinceDefeat < 0) return 0
  const { darkS, flashS, sinkS, sinkDepth } = TITAN_DEFEAT
  return -sinkDepth * smooth((sinceDefeat - darkS - flashS) / sinkS)
}

export interface Point2 {
  x: number
  z: number
}

/** One step from `out` towards `to` at the wade speed; true once there. */
export function wadeStep(out: Point2, to: Point2, dt: number): boolean {
  const dx = to.x - out.x
  const dz = to.z - out.z
  const d = Math.hypot(dx, dz)
  const step = TITAN_WADE.speed * dt
  if (d <= step) {
    out.x = to.x
    out.z = to.z
    return true
  }
  out.x += (dx / d) * step
  out.z += (dz / d) * step
  return false
}

/** Its stride phase in radians from the distance waded: legs swing and the body sways on it. */
export function strideAngle(distance: number): number {
  return (distance / TITAN_WADE.stride) * Math.PI
}

/**
 * The lava river point to climb out of: ahead of the rider in its view, clear of the track and `input.avoid`, nearest the
 * ideal distance. False (and `out` unchanged) if none is.
 */
export function pickRiverSpot(out: Point2, input: PerchInput, river: readonly Point2[], config: PerchConfig = TITAN_PERCH): boolean {
  const { minAhead, maxAhead, ideal, maxOff } = RIVER_SPOT
  let best = Infinity
  for (const p of river) {
    const dx = p.x - input.camera.x
    const dz = p.z - input.camera.z
    const ahead = dx * input.forwardX + dz * input.forwardZ
    if (ahead < minAhead || ahead > maxAhead) continue
    const side = dz * input.forwardX - dx * input.forwardZ
    if (Math.abs(Math.atan2(side, ahead)) > maxOff) continue
    const cost = Math.abs(ahead - ideal) + Math.abs(side)
    if (cost >= best || !perchClear(input, p.x, p.z, config)) continue
    best = cost
    out.x = p.x
    out.z = p.z
  }
  return best < Infinity
}
