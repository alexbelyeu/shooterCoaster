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

/** The track's point at curve parameter `t` (in [0, 1]), between the table's samples; returns the sample before it. */
export function pointAtT(table: ArcTable, t: number, out: { x: number; y: number; z: number }): number {
  const { x, y, z, count } = table
  const at = t * (count - 1)
  const i = Math.min(Math.floor(at), count - 2)
  const k = at - i
  out.x = x[i] + (x[i + 1] - x[i]) * k
  out.y = y[i] + (y[i + 1] - y[i]) * k
  out.z = z[i] + (z[i + 1] - z[i]) * k
  return i
}

/** Nearest sample index to curve parameter `t` (wrapped to [0, 1)); the table samples t evenly. */
export function indexAtT(table: ArcTable, t: number): number {
  const n = table.count - 1
  return Math.round((((t % 1) + 1) % 1) * n) % n
}

/** Whether the seat faces back at arc distance `dist`: between a backwards mechanic's turntables (`ArcTable.backwards`, #716). */
export function facesBackAt(table: ArcTable, dist: number): boolean {
  if (table.backwards) for (const span of table.backwards) if (dist > span.from && dist < span.to) return true
  return false
}

/** `tAtDistance` on a closed loop: any distance wraps around the seam. */
export function tAtLoopDistance(table: ArcTable, dist: number): number {
  const len = table.length
  return len > 0 ? tAtDistance(table, ((dist % len) + len) % len) : 0
}
