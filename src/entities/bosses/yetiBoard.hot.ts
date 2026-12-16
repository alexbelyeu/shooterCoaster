import type { ArcTable } from '@/track/arcLength'
import { clamp01, smooth } from './bossCycle.hot'

/**
 * The Yeti Boards (#1385): its fists broken, it bounds off its ridge across the floes and leaps onto the front car of the
 * train, then hauls itself back along the cars at the rider. Pure and allocation-free per frame. Everything aboard is
 * placed by ride distance ahead of the rider's seat, so the moving car frames it with no new ride mechanic.
 *
 * Sizes are world units on level 4's track (`trackScale` 1.32: the rider's eye 7.9 over the rails, the rails 2.6 apart).
 */
export const YETI_BOARD = {
  /** Cars drawn ahead of the rider's seat; the front car is car 0, the one ahead of the rider's is `cars - 1`. */
  cars: 4,
  carLength: 13,
  carWidth: 4.2,
  /** Its floor (where the Yeti stands) and the top of each car's seat back, over the rails. */
  carTop: 2.25,
  seatBack: 3.2,
  /** Its scale aboard, from 1 on its ridge: ~7 units standing, a head under the rider's eye at the nearest car. */
  scale: 0.007,
  /** Its chest is hit at this many times its drawn size aboard: drawn true it is a speck at the front car. */
  hitScale: 3.5,
  /** The bound from its ridge to the front car: hops across the floes, landing on the car as it rolls. */
  boundS: 1.4,
  hops: 3,
  hopHeight: 160,
  /** A car's length hand over hand; a knock-back's stagger. */
  climbS: 0.9,
  knockS: 0.6,
  /** The car it stands on sinks under its weight and rocks. */
  dip: 0.35,
  rock: 0.05,
  /** Toppled off the side: it rolls over `toppleS`, then drops into the water between the floes over `sinkS`. */
  toppleS: 1.1,
  sinkS: 0.9,
  /** How far out past the car's side it falls. */
  toppleOut: 9,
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
 * `u` seconds into the bound. It shrinks on a log curve as it closes on the rider, so it holds about its size in the
 * frame all the way in instead of swelling over the screen: a 900-unit giant on the ridge, a brute on the car.
 */
export function boundAt(out: Bound, u: number): Bound {
  const B = YETI_BOARD
  const s = clamp01(u / B.boundS)
  out.t = smooth(s)
  out.scale = Math.exp(Math.log(B.scale) * out.t)
  out.lift = Math.abs(Math.sin(s * Math.PI * B.hops)) * B.hopHeight * (1 - out.t)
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

/** Landed on the front car: it starts at once on the climb to the next. */
export function boardLand(b: Board, age: number): void {
  b.car = 0
  b.from = 0
  b.hitWindow = NO_WINDOW
  moveTo(b, 1, age, false)
}

/** A chest hit in roar window `window`: the first knocks it back a car (on the front car it staggers where it is). True if it did. */
export function boardHit(b: Board, window: number, age: number): boolean {
  if (b.hitWindow === window) return false
  b.hitWindow = window
  moveTo(b, Math.max(0, b.car - 1), age, true)
  return true
}

/** Roar window `window` closed: untouched, it climbs a car closer, never past the car ahead of the rider's. */
export function boardWindowEnd(b: Board, window: number, age: number): void {
  if (b.hitWindow === window) return
  moveTo(b, Math.min(NEAREST_CAR, b.car + 1), age, false)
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

export interface Topple {
  /** Its roll onto its side (radians), how far out past the car's middle, and 0 … 1 of its drop into the water. */
  roll: number
  out: number
  drop: number
}

export function toppleAside(out: Topple, sinceDefeat: number): Topple {
  const B = YETI_BOARD
  const t = clamp01(sinceDefeat / B.toppleS)
  out.roll = (Math.PI / 2) * 0.92 * t * t
  out.out = B.toppleOut * smooth(t)
  out.drop = smooth((sinceDefeat - B.toppleS * 0.6) / B.sinkS)
  return out
}

/** The track's point at arc distance `dist`, between the table's samples; any distance wraps around the seam, as `tAtLoopDistance` does. */
export function pointAtLoopDistance<P extends { x: number; y: number; z: number }>(table: ArcTable, dist: number, out: P): P {
  const len = table.length
  const d = len > 0 ? ((dist % len) + len) % len : 0
  const { s } = table
  let lo = 0
  let hi = table.count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (s[mid] <= d) lo = mid
    else hi = mid
  }
  const span = s[hi] - s[lo]
  const k = span > 0 ? (d - s[lo]) / span : 0
  out.x = table.x[lo] + (table.x[hi] - table.x[lo]) * k
  out.y = table.y[lo] + (table.y[hi] - table.y[lo]) * k
  out.z = table.z[lo] + (table.z[hi] - table.z[lo]) * k
  return out
}
