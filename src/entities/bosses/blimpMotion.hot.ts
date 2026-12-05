/**
 * The Golden Blimp fighting back (#1059): it weaves across the rider's view and dips, so the rider tracks its towed
 * balloons, and once they are gone the gondola's hatch opens only in windows, shut (no target) between them.
 */
import { inWindow, type ExposureWindow } from './bossCycle.hot'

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

/** Whether the gondola is shut `sinceExposed` s after its last balloon fell (open at once, then on the hatch's beat). */
export function hatchShut(sinceExposed: number): boolean {
  return !inWindow(BLIMP_HATCH, sinceExposed)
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
