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
 * at a steady `stepS` a balloon lights them, the `lit` nearest it: with one lit, an upright phone had nothing else to shoot
 * (#3094). It waits `waitS` on the first. By day all five are open.
 */
export const BLIMP_NIGHT = { label: 'Chase the Lamp!', waitS: 0.4, stepS: 0.9, lit: 2, homeFrom: 0.4 } as const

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

/** Whether the lamp at `lamp` lights balloon `i`: one of the nearest left, so over a gap it lights those beside it. `hp` has the `count` balloons first. */
export function lampLights(i: number, lamp: number, hp: readonly number[], count: number): boolean {
  if (hp[i] <= 0) return false
  const away = Math.abs(i - lamp)
  let nearer = 0
  for (let j = 0; j < count; j++) {
    const d = Math.abs(j - lamp)
    if (hp[j] > 0 && (d < away || (d === away && j < i))) nearer++
  }
  return nearer < BLIMP_NIGHT.lit
}

/** The lamp's local x (axis 0) or y (1) along the `line` its balloons hang on. */
export function lampOnLine(axis: 0 | 1, lamp: number, line: readonly (readonly [number, number])[]): number {
  const i = Math.min(line.length - 2, Math.floor(lamp))
  return line[i][axis] + (line[i + 1][axis] - line[i][axis]) * clamp01(lamp - i)
}

/** The farthest a narrow view centres from the balloon the lamp is nearest, units: about one place along the line, so it stays in the view. */
const NARROW_ASIDE = 135
const NARROW_HURRY = 0.35

/**
 * What a narrow view crosses with, along x: midway between the two balloons the lamp lights. Over a gap too wide for the view
 * it leans from the nearest one towards the other, which then comes in soon after the first is popped.
 */
export function litX(lamp: number, hp: readonly number[], line: readonly (readonly [number, number])[]): number {
  let near = -1
  for (let i = 0; i < line.length; i++) if (hp[i] > 0 && (near < 0 || Math.abs(i - lamp) < Math.abs(near - lamp))) near = i
  if (near < 0) return 0
  const x = line[near][0]
  for (let i = 0; i < line.length; i++) {
    if (i !== near && lampLights(i, lamp, hp, line.length)) return x + Math.max(-NARROW_ASIDE, Math.min(NARROW_ASIDE, (line[i][0] - x) / 2))
  }
  return x
}

/** A narrow view's time constant (s) by night: quicker than `settle` while over a place off, or the blimp is out of it between the line's two ends (#3303). */
export function litTau(centre: number, wanted: number, settle: number): number {
  return Math.abs(wanted - centre) > NARROW_ASIDE ? NARROW_HURRY : settle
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
