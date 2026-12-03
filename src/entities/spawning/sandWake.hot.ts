import { SAND_WAKE, WAKE_STEP, type SandWake } from './sandWake'

/**
 * A sand wake's per-frame reads (#1361): where its head is, whether it has set off, how far under the sand it still is
 * and how big it draws. Allocation-free (`sc/no-hot-path-alloc`); the planning is `sandWake.ts`.
 */

/** How far along its path the head is, `t` s after the wake starts: 0 at its start, `length` at the slot. */
export function wakeDistance(wake: SandWake, t: number): number {
  return Math.min(wake.length, Math.max(0, t) * SAND_WAKE.speed)
}

/** The point `d` along the path on the drawn ground, `lift` above it, into `out`. */
export function wakePoint(wake: SandWake, d: number, lift: number, out: { x: number; y: number; z: number }): void {
  out.x = wake.fromX + wake.ux * d
  out.z = wake.fromZ + wake.uz * d
  const { ground } = wake
  const at = Math.min(ground.length - 1, Math.max(0, d / WAKE_STEP))
  const i = Math.min(ground.length - 2, Math.floor(at))
  out.y = ground[i] + (ground[i + 1] - ground[i]) * (at - i) + lift
}

/** Whether a waiting wake sets off: the rider within `startRange` of its slot, or `maxWaitSeconds` waited. */
export function wakeSetsOff(wake: SandWake, riderX: number, riderZ: number, waited: number): boolean {
  if (waited >= SAND_WAKE.maxWaitSeconds) return true
  const dx = riderX - wake.toX
  const dz = riderZ - wake.toZ
  return dx * dx + dz * dz <= SAND_WAKE.startRange * SAND_WAKE.startRange
}

/** Under the sand: the window in which a shot on the head unearths it (`UNEARTHED`). */
export function unearths(wake: SandWake, t: number): boolean {
  return t < wake.seconds
}

/** 0 under the sand, rising to 1 as it surfaces at its slot. */
export function surfaced(wake: SandWake, t: number): number {
  return Math.min(1, Math.max(0, (t - wake.seconds) / SAND_WAKE.surfaceSeconds))
}

/** How much bigger its furrow and dust draw `distance` from the rider: 1 within `readRange`, growing to `maxScale`. */
export function wakeScale(distance: number): number {
  return Math.min(SAND_WAKE.maxScale, Math.max(1, distance / SAND_WAKE.readRange))
}
