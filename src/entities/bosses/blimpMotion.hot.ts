/**
 * The Golden Blimp fighting back (#1059): it weaves across the rider's view and dips, so the rider tracks its towed
 * balloons, and once they are gone the gondola's hatch opens only in windows, shut (no target) between them.
 */
import { clamp01, inWindow, windowCycle, type ExposureWindow } from './bossCycle.hot'

export const BLIMP_HATCH: ExposureWindow = { first: 0, period: 3, openS: 2, rampS: 0.25 }

export const BLIMP_WEAVE = {
  /** Half-width across the rider's view and up and down, units; radians a second. */
  across: 110,
  up: 45,
  rate: 0.9,
} as const

/** Sideways weave on top of its slow crossing, 0 as it arrives. */
export function weaveAcross(age: number): number {
  return BLIMP_WEAVE.across * Math.sin(age * BLIMP_WEAVE.rate)
}

export function weaveUp(age: number): number {
  return BLIMP_WEAVE.up * Math.sin(age * BLIMP_WEAVE.rate * 1.6)
}

/**
 * Its move after dark (#2952): its towed balloons are dark, and a target only where a lamp running down the line and back
 * at a steady `stepS` a balloon lights them, `reach` balloons either side of it; it waits `waitS` on the first. By day all
 * five are open.
 */
export const BLIMP_NIGHT = { label: 'Chase the Lamp!', waitS: 0.4, stepS: 0.9, reach: 0.6, homeFrom: 0.4 } as const

/** Where the lamp hangs `age` s into its fight, in balloons down the line of `count`: out from the first to the last and back. */
export function lampAt(age: number, count: number): number {
  const lap = 2 * (count - 1)
  const u = (Math.max(0, age - BLIMP_NIGHT.waitS) / BLIMP_NIGHT.stepS) % lap
  return u < count - 1 ? u : lap - u
}

/**
 * The lamp `dt` s on from `lamp`, running out to the last balloon to stay. From `homeFrom` of the tow ridden it does this, so
 * it is there before the set-down, when only the line's far end is in the view (#3039).
 */
export function lampHome(lamp: number, dt: number, count: number): number {
  return Math.min(count - 1, lamp + dt / BLIMP_NIGHT.stepS)
}

/** Whether the lamp at `lamp` lights balloon `i`; over a gap it lights the nearest one left. `hp` has the `count` balloons first. */
export function lampLights(i: number, lamp: number, hp: readonly number[], count: number): boolean {
  if (hp[i] <= 0) return false
  const away = Math.abs(i - lamp)
  if (away <= BLIMP_NIGHT.reach) return true
  for (let j = 0; j < count; j++) if (hp[j] > 0 && Math.abs(j - lamp) < away) return false
  return true
}

/** The lamp's local x (axis 0) or y (1) along the `line` its balloons hang on. */
export function lampOnLine(axis: 0 | 1, lamp: number, line: readonly (readonly [number, number])[]): number {
  const i = Math.min(line.length - 2, Math.floor(lamp))
  return line[i][axis] + (line[i + 1][axis] - line[i][axis]) * clamp01(lamp - i)
}

/** The middle, along x, of the balloons the lamp lights: a narrow view crosses with it, or the lit one hangs off its side. */
export function litX(lamp: number, hp: readonly number[], line: readonly (readonly [number, number])[]): number {
  let sum = 0
  let n = 0
  for (let i = 0; i < line.length; i++) {
    if (!lampLights(i, lamp, hp, line.length)) continue
    sum += line[i][0]
    n++
  }
  return n ? sum / n : 0
}

/** Whether the gondola is shut `sinceExposed` s after its last balloon fell (open at once, then on the hatch's beat). */
export function hatchShut(sinceExposed: number): boolean {
  return !inWindow(BLIMP_HATCH, sinceExposed)
}

/**
 * The hatch's doors over the gondola's target (#1889): they swing open over the `tell` before each window, so the rider
 * sees it coming, and slam shut over `slam` after it. Its shootable windows stay `BLIMP_HATCH`'s.
 */
export const BLIMP_HATCH_DOORS = { tell: 0.5, slam: 0.15 } as const

/** How far the doors stand open `sinceExposed` s after its last balloon fell: 0 shut … 1 open (all through a window). */
export function hatchSwing(sinceExposed: number): number {
  if (sinceExposed < 0) return 0
  const u = windowCycle(BLIMP_HATCH, sinceExposed)
  if (u < BLIMP_HATCH.openS) return 1
  const tell = BLIMP_HATCH_DOORS.tell
  const slam = BLIMP_HATCH_DOORS.slam
  const closing = 1 - Math.min(1, (u - BLIMP_HATCH.openS) / slam)
  const lead = BLIMP_HATCH.period - u
  return Math.max(closing, lead < tell ? 1 - lead / tell : 0)
}

/** Whether the hatch is in its tell (`sinceExposed` as `hatchSwing`'s): shut, its doors swinging open, its bulbs chasing. */
export function hatchTell(sinceExposed: number): boolean {
  return sinceExposed >= 0 && hatchShut(sinceExposed) && BLIMP_HATCH.period - windowCycle(BLIMP_HATCH, sinceExposed) < BLIMP_HATCH_DOORS.tell
}

/**
 * Where the car is on the track's tow (#1426), from the ride's arc share `t`: before its "Hold on!" (`holdOn` of the lap
 * short of the tow), on the grapple's approach, carried, or set back on the rails.
 */
export type TowStage = 'before' | 'holdOn' | 'carried' | 'after'

export function towStage(t: number, from: number, to: number, holdOn: number): TowStage {
  if (t >= to) return 'after'
  if (t >= from) return 'carried'
  return t >= from - holdOn ? 'holdOn' : 'before'
}

/**
 * Whether a blimp that arrives with the ride at `t` waits for the tow to show its second phase: only when it arrives within
 * `reach` of the lap short of it (level 1's finale). Summoned anywhere else (a Boss Rush stage from the station) it fights
 * as it did before the tow, so it can always be beaten.
 */
export function waitsForTow(t: number, from: number, to: number, reach: number): boolean {
  return t >= from - reach && t < to
}
