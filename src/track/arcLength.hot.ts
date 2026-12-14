/** Per-frame lookups on an arc table (`arcLength.ts` builds it): track parameter ↔ arc distance. */
import type { ArcTable } from './arcLength'

/** Curve parameter t at arc distance `dist` (clamped to [0, length]). */
export function tAtDistance(table: ArcTable, dist: number): number {
  const { s, t, count } = table
  if (dist <= 0) return 0
  if (dist >= table.length) return 1
  let lo = 0
  let hi = count - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (s[mid] < dist) lo = mid
    else hi = mid
  }
  const span = s[hi] - s[lo]
  const f = span > 0 ? (dist - s[lo]) / span : 0
  return t[lo] + (t[hi] - t[lo]) * f
}

/** Arc distance from t = 0 to `t` (clamped to [0, 1]); the inverse of `tAtDistance`. */
export function distanceAtT(table: ArcTable, t: number): number {
  const n = table.count - 1
  const x = Math.min(Math.max(t, 0), 1) * n
  const i = Math.min(Math.floor(x), n - 1)
  return table.s[i] + (table.s[i + 1] - table.s[i]) * (x - i)
}

/** Nearest sample index to curve parameter `t` (wrapped to [0, 1)); the table samples t evenly. */
export function indexAtT(table: ArcTable, t: number): number {
  const n = table.count - 1
  return Math.round((((t % 1) + 1) % 1) * n) % n
}

/** `tAtDistance` on a closed loop: any distance wraps around the seam. */
export function tAtLoopDistance(table: ArcTable, dist: number): number {
  const len = table.length
  return len > 0 ? tAtDistance(table, ((dist % len) + len) % len) : 0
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
