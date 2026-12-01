import type { Vector3 } from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { clamp01, inWindow, smooth, windowCycle, type ExposureWindow, type FlatDir } from './bossCycle.hot'

/**
 * The Storm Roc's motion (Sky Harbour's finale, #1174), pure and on game time so a test can sample it.
 * Local frame: +z is the beak, +y up. Distances are world units, angles radians.
 */
export const ROC = {
  /**
   * Its anchor ahead of the rider on the rider's heading, `above` the point the camera looks at that far ahead (the
   * Helicopter's rule, #966), never lower than `minClearance` over the floor under it (the cloud sea, or the harbour's turf).
   */
  ahead: 640,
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
  /** It rises out of the cloud sea: from `riseDepth` under its anchor over `riseSeconds`, wings held high. */
  riseDepth: 520,
  riseSeconds: 0.7,
} as const

/**
 * Its wings beat for the first `period - openS` s of every `period`, and its gems are shut while they do (#1059): open in
 * the glides between. The cycle starts with a glide, so its gems are open as it rises out of the clouds.
 */
export const ROC_BEAT: ExposureWindow = { first: 0, period: 3.6, openS: 3.25, rampS: 0.25 }
/** Wing strokes in one beat, and how far each sweeps the wing up and down. */
export const BEAT_STROKES = 2
export const BEAT_SWING = 0.75

/**
 * Its dive at the car, every `period` s from `first`: the tell (a lightning flash and arcs crackling between its wingtips)
 * for `tellS`, the dive in to `near` ahead and `drop` lower over `diveS`, then the climb back over `climbS`.
 */
export const ROC_DIVE = { first: 5.5, period: 8, tellS: 0.9, diveS: 1.1, climbS: 1.7, near: 300, drop: 110 } as const

/** Its ball lightning, from the beak in the glides, passing the camera `side` to one side (alternating) and `drop` below. */
export const ROC_THROW = { every: 2.4, flightS: 2.2, side: 90, drop: 20, wobble: 26, overshoot: 0.12, pool: 6 } as const

/** Its defeat: struck by its own thunder, it tumbles back through the cloud sea. */
export const ROC_FALL = { gravity: 240, tumble: 1.6, pitch: 1.1, exitSeconds: 3.5, under: 90 } as const

export interface RocPose {
  /** Added to its anchor's height (the bob, the rise, the dive's drop). */
  dy: number
  pitch: number
  roll: number
  yaw: number
  /** Each wing's lift about its hinge, positive tip up. */
  flap: number
  /** Each wing's sweep back, 0 spread. */
  fold: number
  /** How far it has fallen since its defeat. */
  drop: number
}

/** Whether its gems are shut `age` s into its fight: while its wings beat. */
export function gemsShut(age: number): boolean {
  return !inWindow(ROC_BEAT, age)
}

/** Each wing's lift `age` s into its fight: `BEAT_STROKES` strokes while it beats, a slow flex while it glides. */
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

/** How far it has fallen `t` s after its defeat. */
export function fallDrop(t: number): number {
  return t <= 0 ? 0 : 0.5 * ROC_FALL.gravity * t * t
}

/**
 * Its pose `age` s into its fight, given its dive: a bob in its glide, banked into its circle, pitched down into the dive
 * and up out of it, wings held high in the rise and swept back in the dive; `sinceDefeat` ≥ 0 its tumble and fall.
 */
export function rocPose(out: RocPose, age: number, dive: DiveState, sinceDefeat: number): RocPose {
  const rising = 1 - smooth(clamp01(age / ROC.riseSeconds))
  out.dy = Math.sin(age * 1.4) * 14 + riseHeight(age) - ROC_DIVE.drop * dive.k
  out.pitch = (dive.diving ? 0.45 : -0.3) * dive.k - 0.35 * rising
  out.roll = -ROC.bank * Math.cos(age * ROC.circleRate)
  out.yaw = 0.3 * Math.cos(age * ROC.circleRate)
  out.flap = wingFlap(age) * (1 - dive.k) + 0.6 * rising
  out.fold = 0.7 * dive.k
  out.drop = 0
  if (sinceDefeat >= 0) {
    out.pitch += ROC_FALL.pitch * clamp01(sinceDefeat / 0.8)
    out.roll += ROC_FALL.tumble * sinceDefeat
    out.flap = 0.9 * Math.sin(sinceDefeat * 9) * Math.max(0, 1 - sinceDefeat / 1.5)
    out.fold = 0.4
    out.drop = fallDrop(sinceDefeat)
  }
  return out
}

/** The camera's pitch from its world direction `dir`: rise over run, 0 when it looks straight up or down. */
export function lookSlope(dir: { x: number; y: number; z: number }): number {
  const run = Math.hypot(dir.x, dir.z)
  return run > 1e-3 ? dir.y / run : 0
}

/**
 * Where it flies `age` s into its fight: ahead of the camera on the rider's heading `h`, circling a point there, drawn in to
 * `ROC_DIVE.near` by a dive's `k`. `lookSlope` is the camera's pitch as rise over run (`lookSlope()`), 0 for a level look.
 */
export function rocAnchor(out: Vector3, cam: Vector3, h: FlatDir, age: number, diveK: number, ground: HeightFunction, lookSlope = 0): Vector3 {
  const a = age * ROC.circleRate
  const circle = ROC.ahead + ROC.depth * Math.cos(a)
  const ahead = circle + (ROC_DIVE.near - circle) * diveK
  const side = ROC.side * Math.sin(a) * (1 - diveK)
  out.set(cam.x + h.x * ahead - h.z * side, 0, cam.z + h.z * ahead + h.x * side)
  const slope = Math.min(Math.max(lookSlope, -ROC.maxLookSlope), ROC.maxLookSlope)
  out.y = Math.max(cam.y + slope * ahead + ROC.above, ground(out.x, out.z) + ROC.minClearance)
  return out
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
