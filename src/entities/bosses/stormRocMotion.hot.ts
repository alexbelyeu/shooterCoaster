import type { Vector3 } from 'three'
import type { ArcTable } from '@/track/arcLength'
import { indexAtT, tAtDistance } from '@/track/arcLength.hot'
import type { HeightFunction } from '@/utils/terrainNoise'
import { clamp01, inWindow, smooth, windowCycle, type ExposureWindow, type FlatDir } from './bossCycle.hot'
import { fallDrop, frameAnchor } from './bossAim.hot'

/**
 * The Kite Fortress's motion (Sky Harbour's finale, #1755; the Storm Roc's before it, #1174, whose `ROC_` names it keeps),
 * pure and on game time so a test can sample it. Local frame: +z faces the rider, +y up. Distances are world units, angles
 * radians. Its sails' "beat" is a shudder, its "glide" a steady pull.
 */
export const ROC = {
  /**
   * Its anchor ahead of the rider on the rider's heading, `above` the point the camera looks at that far ahead (the
   * Helicopter's rule, #966), never lower than `minClearance` over the floor under it (the cloud sea, or the harbour's turf).
   * Far enough that its whole silhouette, wing tips, cupola and crane claws, stands in the view with sky round it (#2081):
   * at 640 one sail panel filled the frame.
   */
  ahead: 800,
  above: 90,
  minClearance: 160,
  maxLookSlope: 0.4,
  /**
   * It circles a point ahead in the rider's frame: `side` across and `depth` along the heading, one lap every
   * `2π / circleRate` s, banking into the turn.
   */
  side: 100,
  depth: 120,
  circleRate: 0.5,
  bank: 0.35,
  followTau: 0.3,
  headingTau: 0.25,
  /** It rises up through the hole in the cloud sea (#1400): from `riseDepth` under its anchor over `riseSeconds`, wings held high. */
  riseDepth: 1000,
  riseSeconds: 1.2,
} as const

/**
 * Its sails shudder in a gust for `period - openS` s of every `period`, and its lanterns are shut while they do (#1059):
 * lit while its sails hold steady between. The cycle starts steady, so its lanterns are lit as it rises out of the clouds.
 */
export const ROC_BEAT: ExposureWindow = { first: 0, period: 3.6, openS: 3.25, rampS: 0.25 }
/** Shudders in one gust, and how hard each one shakes a sail (`RocPose.flap`). */
export const BEAT_STROKES = 2
export const BEAT_SWING = 0.75

/**
 * Its dive at the car, every `period` s from `first`: the tell (a lightning flash and arcs crackling between its outer cells)
 * for `tellS`, the dive in to `near` ahead and `drop` lower over `diveS`, then the climb back over `climbS`.
 */
export const ROC_DIVE = { first: 5.5, period: 8, tellS: 0.9, diveS: 1.1, climbS: 1.7, near: 680, drop: 110 } as const

/** Its ball lightning, from its core while its sails hold steady, passing the camera `side` to one side (alternating) and `drop` below. */
export const ROC_THROW = { every: 2.4, flightS: 2.2, side: 90, drop: 20, wobble: 26, overshoot: 0.12, pool: 6 } as const

/** Its defeat: struck by its own thunder, its wing sails fold shut (`fold` radians over `foldS`) and it tumbles into the cloud sea. */
export const ROC_FALL = { gravity: 240, tumble: 1.6, pitch: 1.1, exitSeconds: 3.5, under: 300, fold: 1.3, foldS: 0.9 } as const

export interface RocPose {
  /** Added to its anchor's height (the bob, the rise, the dive's drop). */
  dy: number
  pitch: number
  roll: number
  yaw: number
  /** Each wing sail's shudder: its pitch about its middle spar, in units of the component's `SAIL_SHUDDER`. */
  flap: number
  /** Each wing sail's fold back about its hinge, radians: 0 while it fights, folding shut as it falls. */
  fold: number
  /** How far it has fallen since its defeat. */
  drop: number
}

/** Whether its gems are shut `age` s into its fight: while its wings beat. */
export function gemsShut(age: number): boolean {
  return !inWindow(ROC_BEAT, age)
}

/** Each wing sail's shudder `age` s into its fight: `BEAT_STROKES` shakes in a gust, a slow sway while it holds steady. */
export function wingFlap(age: number): number {
  const u = windowCycle(ROC_BEAT, age)
  const beatS = ROC_BEAT.period - ROC_BEAT.openS
  if (u >= ROC_BEAT.openS) return BEAT_SWING * Math.sin(((u - ROC_BEAT.openS) / beatS) * BEAT_STROKES * Math.PI * 2)
  return 0.14 + 0.08 * Math.sin(age * 1.3)
}

export interface DiveState {
  /** 0 at its circle, 1 at the bottom of the dive. */
  k: number
  /** In the dive's tell: the flash and the arcs. */
  tell: boolean
  /** Descending (pitched down) rather than climbing. */
  diving: boolean
}

/** Its dive `age` s into its fight. */
export function diveAt(out: DiveState, age: number): DiveState {
  const { first, period, tellS, diveS, climbS } = ROC_DIVE
  out.k = 0
  out.tell = false
  out.diving = false
  const u = age - first
  if (u < 0) return out
  const c = u % period
  if (c < tellS) {
    out.tell = true
  } else if (c < tellS + diveS) {
    out.k = smooth((c - tellS) / diveS)
    out.diving = true
  } else if (c < tellS + diveS + climbS) {
    out.k = 1 - smooth((c - tellS - diveS) / climbS)
  }
  return out
}

/** Extra height while it rises out of the clouds: `-riseDepth` at 0 s, eased to 0 by `riseSeconds`. */
export function riseHeight(age: number): number {
  return -ROC.riseDepth * (1 - smooth(clamp01(age / ROC.riseSeconds)))
}

/**
 * Its pose `age` s into its fight, given its dive: a bob in its glide, banked into its circle, pitched down into the dive
 * and up out of it, its sails straining in the rise and still in the dive; `sinceDefeat` ≥ 0 its tumble and fall, its wing
 * sails folding shut.
 */
export function rocPose(out: RocPose, age: number, dive: DiveState, sinceDefeat: number): RocPose {
  const rising = 1 - smooth(clamp01(age / ROC.riseSeconds))
  out.dy = Math.sin(age * 1.4) * 14 + riseHeight(age) - ROC_DIVE.drop * dive.k
  out.pitch = (dive.diving ? 0.45 : -0.3) * dive.k - 0.35 * rising
  out.roll = -ROC.bank * Math.cos(age * ROC.circleRate)
  out.yaw = 0.3 * Math.cos(age * ROC.circleRate)
  out.flap = wingFlap(age) * (1 - dive.k) + 0.6 * rising
  out.fold = 0
  out.drop = 0
  if (sinceDefeat >= 0) {
    out.pitch += ROC_FALL.pitch * clamp01(sinceDefeat / 0.8)
    out.roll += ROC_FALL.tumble * sinceDefeat
    out.flap = 0.9 * Math.sin(sinceDefeat * 9) * Math.max(0, 1 - sinceDefeat / 1.5)
    out.fold = ROC_FALL.fold * smooth(clamp01(sinceDefeat / ROC_FALL.foldS))
    out.drop = fallDrop(sinceDefeat, ROC_FALL.gravity)
  }
  return out
}

/**
 * Where it flies `age` s into its fight: ahead of the camera on the rider's heading `h`, circling a point there, drawn in to
 * `ROC_DIVE.near` by a dive's `k`. `slope` is the camera's pitch as rise over run (`lookSlope()`), 0 for a level look; the
 * framing is `frameAnchor`'s.
 */
export function rocAnchor(out: Vector3, cam: Vector3, h: FlatDir, age: number, diveK: number, ground: HeightFunction, slope = 0, hover = 0): Vector3 {
  const a = age * ROC.circleRate
  const circle = ROC.ahead + ROC.depth * Math.cos(a)
  return frameAnchor(out, cam, h, circle + (ROC_DIVE.near - circle) * diveK, ROC.side * Math.sin(a) * (1 - diveK) * (1 - hover), ROC, ground, slope)
}

/**
 * Its carries (#1402): once both storm lanterns are broken it stops diving and throwing, and every `period` s from `lead` after
 * the wings fall it swoops low and tears a rock off the islands below (`grabS`: the island itself, flown up into its claws by
 * `islandGrabAt` (#1531), or past the last island a rock rising `rise` into its claws from under it), then hovers over the track ahead with it, climbing `climb` (`holdS`), and drops
 * it onto the rails: shootable as it falls (`gravity`), it smashes the track if it lands. `talon` is where the rock's turf
 * hangs in its claws, in its local frame, the rock `rockRadius` across; it lands on the track no further than `reach` along it ahead.
 */
export const ROC_CARRY = {
  lead: 0.4, grabS: 1, holdS: 3.5, period: 6, dip: 60, climb: 400, rise: 420,
  talon: [0, -262, 0], rockRadius: 90, gravity: 260, reach: 1600, spanLead: 150,
} as const

/**
 * A carried island `k` (0 → 1) through its grab (#1531): torn from its place (`isle`, its turf's middle) and flown up into
 * the claws at `talon`, easing off and in. `out` may be `talon`.
 */
export function islandGrabAt(out: Vector3, isle: { x: number; top: number; z: number }, talon: Vector3, k: number): Vector3 {
  const e = smooth(k)
  return out.set(isle.x + (talon.x - isle.x) * e, isle.top + (talon.y - isle.top) * e, isle.z + (talon.z - isle.z) * e)
}

/** How high a dropped rock's centre sits above the rail it lands on. */
export const ROCK_KEEL = 0.9 * ROC_CARRY.rockRadius

export interface CarryState {
  /** None yet (its wings' phase, or before the first), grabbing a rock, holding it (both with its chest open), or after the drop (open again once the rock is down, `chestOpen`). */
  stage: 'none' | 'grab' | 'hold' | 'after'
  /** 0 → 1 through its stage. */
  k: number
  /** Which carry, from 0. */
  n: number
}

/** Its carry `sinceWings` s after both storm lanterns broke (negative before). */
export function carryAt(out: CarryState, sinceWings: number): CarryState {
  const { lead, grabS, holdS, period } = ROC_CARRY
  const u = sinceWings - lead
  out.stage = 'none'
  out.k = 0
  out.n = 0
  if (sinceWings < 0 || u < 0) return out
  out.n = Math.floor(u / period)
  const c = u - out.n * period
  if (c < grabS) {
    out.stage = 'grab'
    out.k = c / grabS
  } else if (c < grabS + holdS) {
    out.stage = 'hold'
    out.k = (c - grabS) / holdS
  } else {
    out.stage = 'after'
    out.k = (c - grabS - holdS) / (period - grabS - holdS)
  }
  return out
}

/** Its core is shut only while the rock it let go is out (`rockOut`: held or falling), so a rock shot at once leaves no gap (#2177). */
export function chestOpen(c: CarryState, rockOut: boolean): boolean {
  return c.stage === 'grab' || c.stage === 'hold' || (c.stage === 'after' && !rockOut)
}

/** How far it has drawn in over the track ahead (0 its circle, 1 straight ahead on the rider's heading: `rocAnchor`'s `hover`). */
export function carryHover(c: CarryState): number {
  return c.stage === 'grab' ? smooth(c.k) : c.stage === 'hold' ? 1 : c.stage === 'after' ? 1 - smooth(c.k) : 0
}

/** Height added to its anchor through a carry: a dip to grab the rock, the climb holding it, easing back after the drop. */
export function carryLift(c: CarryState): number {
  const { dip, climb } = ROC_CARRY
  if (c.stage === 'grab') return -dip * Math.sin(Math.PI * c.k)
  if (c.stage === 'hold') return climb * smooth(c.k)
  return c.stage === 'after' ? climb * (1 - smooth(c.k)) : 0
}

/** The shortest fall, and the longest: one rock serves the carry, so a drop must land before the next grab starts. */
export const ROCK_FALL_MIN_S = 0.4
export const ROCK_FALL_MAX_S = ROC_CARRY.period - ROC_CARRY.grabS - ROC_CARRY.holdS - 0.05

/** Seconds a dropped rock falls `height` under `ROC_CARRY.gravity`, within `ROCK_FALL_MIN_S`..`ROCK_FALL_MAX_S`. */
export function rockFallSeconds(height: number): number {
  return Math.min(ROCK_FALL_MAX_S, Math.max(ROCK_FALL_MIN_S, Math.sqrt((2 * Math.max(height, 0)) / ROC_CARRY.gravity)))
}

/** A dropped rock `s` of its fall from `from` onto `to` (1 on it): drifting across at a steady rate, falling ever faster. */
export function rockAt(out: Vector3, from: Vector3, to: Vector3, s: number): Vector3 {
  return out.set(from.x + (to.x - from.x) * s, from.y + (to.y - from.y) * s * s, from.z + (to.z - from.z) * s)
}

/**
 * Where a rock dropped over (`x`, `z`) lands: the track sample nearest it across the ground, searched from sample `from`
 * (the car's) to `ROC_CARRY.reach` along the ride ahead, so it lands on the rails in front of the car, never on another
 * stretch of the loop under it.
 */
export function landingIndex(table: ArcTable, from: number, x: number, z: number): number {
  const n = table.count - 1
  const step = table.length / n
  const span = Math.min(n, Math.ceil(ROC_CARRY.reach / step))
  let best = from
  let bestD = Infinity
  for (let j = 0; j <= span; j++) {
    const i = (from + j) % n
    const d = (table.x[i] - x) ** 2 + (table.z[i] - z) ** 2
    if (d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

/**
 * Where a rock aimed at the track's breakable spans lands (#1498): the middle of the first whole span (in ride order) that
 * starts at least `ROC_CARRY.spanLead` ahead of sample `from` and ends within `ROC_CARRY.reach` of it, so it breaks before
 * the car gets there; -1 when there is none (it falls on the rails nearest it, `landingIndex`).
 */
export function spanLandingIndex(table: ArcTable, from: number, spans: readonly { from: number; to: number; broken: boolean }[]): number {
  const here = table.s[from]
  for (const span of spans) {
    if (span.broken) continue
    const start = span.from * table.length - here
    const end = span.to * table.length - here
    if (start >= ROC_CARRY.spanLead && end <= ROC_CARRY.reach) return indexAtT(table, tAtDistance(table, ((span.from + span.to) / 2) * table.length))
  }
  return -1
}

/** A ball lightning's place `s` of its flight from `from` to `to` (1 at `to`, past it after): straight, wobbling as it goes. */
export function boltAt(out: Vector3, from: Vector3, to: Vector3, s: number, seed: number): Vector3 {
  const w = ROC_THROW.wobble * Math.sin(s * Math.PI)
  out.set(
    from.x + (to.x - from.x) * s + w * Math.sin(s * 11 + seed),
    from.y + (to.y - from.y) * s + w * Math.cos(s * 13 + seed * 2),
    from.z + (to.z - from.z) * s,
  )
  return out
}

/** Whether a bolt went past the camera between flight fractions `prevS` and `s`. */
export function passedCamera(prevS: number, s: number): boolean {
  return prevS < 1 && s >= 1
}

/** Its own bursts on defeat, through the effects pool: the thunderclap off its body and the cloud it falls through. */
export const ROC_DEFEAT_BURSTS = 2
