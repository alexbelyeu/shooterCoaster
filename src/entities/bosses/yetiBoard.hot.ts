import type { ArcTable } from '@/track/arcLength'
import { pointAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { clamp01, smooth } from './bossCycle.hot'
import * as YETI_BOARD from './yetiBoardFigures'
import * as YETI_FALL from './yetiFallFigures'

export { YETI_BOARD, YETI_FALL }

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
  const s = clamp01(u / YETI_BOARD.boundS)
  out.t = smooth(s)
  const k = 1 - out.t
  out.scale = YETI_BOARD.scale + (from - YETI_BOARD.scale) * (YETI_BOARD.shrinkLinear * k + (1 - YETI_BOARD.shrinkLinear) * k ** 3)
  out.lift = Math.abs(Math.sin(s * Math.PI * YETI_BOARD.hops)) * YETI_BOARD.hopHeight * k * Math.min(1, s / YETI_BOARD.hopEaseIn)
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

/** 0 lashed down … 1 overboard: the cars' cargo `u` seconds after it lands. */
export function cargoLost(u: number): number {
  return clamp01(u / YETI_BOARD.shedS)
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
  const s = clamp01(u / YETI_FALL.flyS)
  const stuckFor = Math.max(0, u - YETI_FALL.flyS)
  out.t = smooth(s)
  // Grows ahead of its distance, so it is never a speck between the car and the snow.
  out.scale = from + (YETI_FALL.scale - from) * out.t * (1.7 - 0.7 * out.t)
  out.lift = Math.abs(Math.sin(s * Math.PI * YETI_FALL.hops)) * YETI_FALL.hopHeight * out.t
  out.pitch = -2 * Math.PI * YETI_FALL.turns * s
  out.roll = YETI_FALL.kick * Math.sin(stuckFor * 13)
  out.sink = smooth((u - YETI_FALL.sinkAt) / YETI_FALL.sinkS)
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
  const p = clamp01((u - YETI_FALL.slideDelayS * scatter(i, 0.29)) / YETI_FALL.slideS)
  const run = p * Math.sqrt(p)
  const rest = 100 * scatter(i, 0.413) - 50
  out.along = YETI_FALL.slideWide * (2 * scatter(i, 0.618) - 1)
  out.out = rest + (YETI_FALL.slideUp * (0.5 + 0.5 * scatter(i, 0.755)) - rest) * (1 - run)
  out.radius = (4 + 10 * scatter(i, 0.867) ** 2) * Math.min(1, p * 5)
  out.roll = run * 14
  return out
}

/** The track's point at arc distance `dist`, between the table's samples; any distance wraps around the seam, as `tAtLoopDistance` does. */
export function pointAtLoopDistance<P extends { x: number; y: number; z: number }>(table: ArcTable, dist: number, out: P): P {
  pointAtT(table, tAtLoopDistance(table, dist), out)
  return out
}
