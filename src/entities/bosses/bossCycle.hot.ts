import { clamp01, smoothstep } from '@/utils/ease'
/** What the ground bosses share, pure and allocation-free per frame: exposure windows, when to move on, the rider's heading. */

export { clamp01, smoothstep as smooth }

/** An angle (rad) within half a turn of 0. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** `current` turned `k` (0..1) of the shortest way to `target`. */
export function approachAngle(current: number, target: number, k: number): number {
  return current + wrap(target - current) * k
}

/** A window that opens every `period` s from `first` and stays open `openS`, easing in and out over `rampS`. */
export interface ExposureWindow {
  first: number
  period: number
  openS: number
  rampS: number
}

/** Time into the current window, negative before the first. */
export function windowCycle(w: ExposureWindow, t: number): number {
  const u = t - w.first
  return u < 0 ? u : u % w.period
}

export function inWindow(w: ExposureWindow, t: number): boolean {
  const u = windowCycle(w, t)
  return u >= 0 && u < w.openS
}

/** 0 closed … 1 open. */
export function windowAmount(w: ExposureWindow, t: number): number {
  const u = windowCycle(w, t)
  if (u < 0 || u >= w.openS) return 0
  return Math.min(smoothstep(u / w.rampS), smoothstep((w.openS - u) / w.rampS))
}

/** 0 while open. */
export function timeToWindow(w: ExposureWindow, t: number): number {
  const u = windowCycle(w, t)
  if (u < 0) return -u
  return u < w.openS ? 0 : w.period - u
}
