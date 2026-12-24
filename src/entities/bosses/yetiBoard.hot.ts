import type { ArcTable } from '@/track/arcLength'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { clamp01, smooth } from './bossCycle.hot'

/**
 * The Yeti Boards (#1385): its fists broken, it bounds off its ridge across the floes and leaps onto the front car of the
 * train, then hauls itself back along the cars at the rider; a chest hit knocks it back a car, once a roar window. Pure and allocation-free per frame. Everything aboard is
 * placed by ride distance ahead of the rider's seat, so the moving car frames it with no new ride mechanic.
 *
 * Sizes are world units on level 4's track (`trackScale` 1.32: the rider's eye 7.9 over the rails, the rails 2.6 apart).
 */
export const YETI_BOARD = {
  /**
   * Cars drawn ahead of the rider's seat; the front car is car 0, the one ahead of the rider's is `cars - 1`. Two (#2122): on
   * the front of four, 52 ahead, it stood ~40 px tall in the 540 px review frame, smaller than the HUD's score.
   */
  cars: 2,
  carLength: 13,
  carWidth: 4.2,
  /** Its floor (where the Yeti stands) and the top of each car's seat back, over the rails. */
  carTop: 2.25,
  seatBack: 3.2,
  /**
   * Its scale aboard, from 1 on its ridge: ~14 units standing, ~180 px tall on the front car and twice that on the next, where
   * it towers over the rider with its chest under the centre third's top (#2122).
   */
  scale: 0.016,
  /** Its chest is hit at this many times its drawn size aboard: as wide in the world as it was at 0.007 × 3.5. */
  hitScale: 1.6,
  /** The bound from its ridge to the front car: hops across the floes, landing on the car as it rolls. */
  boundS: 1.4,
  hops: 3,
  hopHeight: 160,
  /** The first hop grows over this share of the bound: off the ridge at full size, a full hop put its head over the frame. */
  hopEaseIn: 0.3,
  /** See `boundAt`. */
  shrinkLinear: 0.6,
  /** A car's length hand over hand; a knock-back's stagger; the breath it takes before it climbs again. */
  climbS: 0.9,
  knockS: 0.6,
  restS: 0.3,
  /** The car it stands on sinks under its weight and rocks; the one it lands on slams down `jolt` more and eases back over `joltS`. */
  dip: 0.45,
  rock: 0.06,
  jolt: 1.6,
  joltS: 0.5,
} as const

/** The car ahead of the rider's: the nearest the Yeti comes. */
export const NEAREST_CAR = YETI_BOARD.cars - 1

/** Ride distance from the rider's seat to the middle of car `car` (0 the front car; fractional between two). */
export function carAhead(car: number): number {
  return (YETI_BOARD.cars - car) * YETI_BOARD.carLength
}

export interface Bound {
  /** 0 on its ridge … 1 on the front car. */
  t: number
  lift: number
  scale: number
}

/**
 * `u` seconds into the bound, from scale `from` on its ridge. It shrinks as it closes on the rider, so it holds about its
 * size in the frame all the way in instead of swelling over the screen: a 900-unit giant on the ridge, a brute on the car.
 * Its scale falls in step with its distance near the car (`shrinkLinear` of it linear in what is left of the bound) and the
 * rest on a cubic, so its head stays in the frame early on: on a log curve it shrank faster than it came in, a ~55 px
 * speck mid-air between ~220 px on the ridge and on the car (#2122).
 */
export function boundAt(out: Bound, u: number, from: number): Bound {
  const B = YETI_BOARD
  const s = clamp01(u / B.boundS)
  out.t = smooth(s)
  const k = 1 - out.t
  out.scale = B.scale + (from - B.scale) * (B.shrinkLinear * k + (1 - B.shrinkLinear) * k ** 3)
  out.lift = Math.abs(Math.sin(s * Math.PI * B.hops)) * B.hopHeight * k * Math.min(1, s / B.hopEaseIn)
  return out
}

/** Where it is along the train. */
export interface Board {
  /** The car it is on or making for, the car it left, and when (game age). */
  car: number
  from: number
  movedAt: number
  /** The last move was a knock-back (a stagger), not a climb. */
  knocked: boolean
  /** The roar window that last knocked it back: each window knocks it back once. */
  hitWindow: number
}

/** `hitWindow` before any window took a hit (the first roar aboard is window -1 when the last fist broke mid-roar). */
const NO_WINDOW = -Infinity

export function createBoard(): Board {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per Yeti mount
  return { car: 0, from: 0, movedAt: -Infinity, knocked: false, hitWindow: NO_WINDOW }
}

function moveTo(b: Board, car: number, age: number, knocked: boolean): void {
  b.from = seatOf(b, age)
  b.car = car
  b.movedAt = age
  b.knocked = knocked
}

/** Landed on the front car: as if a climb had just ended there, it climbs on for the next after `restS`. */
export function boardLand(b: Board, age: number): void {
  b.car = 0
  b.from = 0
  b.knocked = false
  b.movedAt = age - YETI_BOARD.climbS
  b.hitWindow = NO_WINDOW
}

/** A chest hit in roar window `window`: the first knocks it back a car (on the front car it staggers where it is). True if it did. */
export function boardHit(b: Board, window: number, age: number): boolean {
  if (b.hitWindow === window) return false
  b.hitWindow = window
  moveTo(b, Math.max(0, b.car - 1), age, true)
  return true
}

/**
 * Each frame aboard: its last move done and a breath taken, it climbs a car closer, never past the car ahead of the rider's.
 * It climbs on whether or not it is hit (#2122): climbing only on a window that took no hit, the review's player (who hits every
 * window) held it on the front car for the whole fight. A hit still knocks it back a car, once a window (`boardHit`).
 */
export function boardClimb(b: Board, age: number): void {
  if (b.car >= NEAREST_CAR) return
  const dur = b.knocked ? YETI_BOARD.knockS : YETI_BOARD.climbS
  if (age - b.movedAt >= dur + YETI_BOARD.restS) moveTo(b, b.car + 1, age, false)
}

/** How far the car it landed on is slammed down `u` seconds after it lands: all of `jolt` at once, easing back over `joltS`. */
export function landJolt(u: number): number {
  const k = u / YETI_BOARD.joltS
  return k < 0 || k >= 1 ? 0 : YETI_BOARD.jolt * (1 - k) * (1 - k)
}

/** Its car as a continuous position (0 the front car), easing from the last move. */
export function seatOf(b: Board, age: number): number {
  const dur = b.knocked ? YETI_BOARD.knockS : YETI_BOARD.climbS
  return b.from + (b.car - b.from) * smooth(clamp01((age - b.movedAt) / dur))
}

/** 0 … 1: crouched hand over hand while it climbs a car. */
export function climbing(b: Board, age: number): number {
  const u = (age - b.movedAt) / YETI_BOARD.climbS
  return b.knocked || u < 0 || u >= 1 ? 0 : Math.sin(Math.PI * u)
}

/** 0 … 1: thrown back on its heels by a knock-back. */
export function stagger(b: Board, age: number): number {
  const u = (age - b.movedAt) / YETI_BOARD.knockS
  return !b.knocked || u < 0 || u >= 1 ? 0 : Math.sin(Math.PI * u)
}

/** How much of its weight car `car` bears with it at `seat` (0 … 1). */
export function carLoad(seat: number, car: number): number {
  return Math.max(0, 1 - Math.abs(seat - car))
}

/**
 * Beaten, it is thrown up the valley, growing back as it goes, to land head first beside the rails and bring the slope down:
 * off the side of the car it was out of view 1 s into the 3 the run still has (#2293).
 */
export const YETI_FALL = {
  /** Where it lands: this far ahead of the seat at the kill (the seat rides ~390 of it by the run's end) and `landOut` out on the rails' left. */
  ahead: 620,
  out: 75,
  /** Where the seat is about as it lands: `landOut` reads the bend from there. */
  bendAhead: 260,
  /** Its scale there: ~180 units tall. */
  scale: 0.2,
  flyS: 1.4,
  hops: 2,
  hopHeight: 90,
  /** Backward turns in the air: a half over, so it lands upside down. */
  turns: 1.5,
  /** Its middle over the snow, as a share of its half height: buried to the shoulders. */
  stuck: 0.55,
  kick: 0.16,
  /** If the ride goes on, the snow closes over it before the rider is alongside. */
  sinkAt: 3.2,
  sinkS: 0.8,
  /** The avalanche: lumps set off over `slideDelayS`, each sliding for `slideS` from up the slope, `slideUp` out past it, across `slideWide` either way. */
  lumps: 110,
  slideDelayS: 0.7,
  slideS: 1,
  slideUp: 170,
  slideWide: 100,
} as const

/** How far out it lands, `bend` radians round from `bendAhead`: wider past the valley's hairpin (50 s), or an upright phone swung in late to it. */
export function landOut(bend: number): number {
  return YETI_FALL.out * (2 - Math.cos(bend))
}

export interface Fall {
  /** 0 where it was beaten … 1 where it lands. */
  t: number
  lift: number
  scale: number
  /** Its pitch, and its legs' kicking (roll) once it is stuck. */
  pitch: number
  roll: number
  /** 0 … 1 of its sinking under the snow. */
  sink: number
}

/** `u` seconds after its defeat, thrown from scale `from`. */
export function fallAt(out: Fall, u: number, from: number): Fall {
  const F = YETI_FALL
  const s = clamp01(u / F.flyS)
  const stuckFor = Math.max(0, u - F.flyS)
  out.t = smooth(s)
  // Grows ahead of its distance, so it is never a speck between the car and the snow.
  out.scale = from + (F.scale - from) * out.t * (1.7 - 0.7 * out.t)
  out.lift = Math.abs(Math.sin(s * Math.PI * F.hops)) * F.hopHeight * out.t
  out.pitch = -2 * Math.PI * F.turns * s
  out.roll = F.kick * Math.sin(stuckFor * 13)
  out.sink = smooth((u - F.sinkAt) / F.sinkS)
  return out
}

export interface Lump {
  /** Along the rails from where the Yeti landed, and out from it up the slope. */
  along: number
  out: number
  /** 0 until it is set off. */
  radius: number
  roll: number
}

/** 0 … 1, scattered over lumps by `step`. */
function scatter(i: number, step: number): number {
  return (i * step) % 1
}

/** Lump `i` of the avalanche `u` seconds after the Yeti lands. */
export function lumpAt(out: Lump, i: number, u: number): Lump {
  const F = YETI_FALL
  const p = clamp01((u - F.slideDelayS * scatter(i, 0.29)) / F.slideS)
  const run = p * Math.sqrt(p)
  const rest = 100 * scatter(i, 0.413) - 50
  out.along = F.slideWide * (2 * scatter(i, 0.618) - 1)
  out.out = rest + (F.slideUp * (0.5 + 0.5 * scatter(i, 0.755)) - rest) * (1 - run)
  out.radius = (4 + 10 * scatter(i, 0.867) ** 2) * Math.min(1, p * 5)
  out.roll = run * 14
  return out
}

/** `values` `k` of the way from `lo` to the next. */
function between(values: ArcTable['x'], lo: number, k: number): number {
  return values[lo] + (values[lo + 1] - values[lo]) * k
}

/** The track's point at arc distance `dist`, between the table's samples; any distance wraps around the seam, as `tAtLoopDistance` does. */
export function pointAtLoopDistance<P extends { x: number; y: number; z: number }>(table: ArcTable, dist: number, out: P): P {
  // The table samples t evenly.
  const at = tAtLoopDistance(table, dist) * (table.count - 1)
  const lo = Math.min(Math.floor(at), table.count - 2)
  out.x = between(table.x, lo, at - lo)
  out.y = between(table.y, lo, at - lo)
  out.z = between(table.z, lo, at - lo)
  return out
}
