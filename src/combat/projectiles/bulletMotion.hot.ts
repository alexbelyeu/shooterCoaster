/**
 * Projectile motion + swept hit test (pure, unit-tested; no three.js imports).
 *
 * Bullets used to move a fixed 14 units per *frame*, so at phone frame rates
 * they flew slowly and missed moving targets, and a point-in-sphere test could
 * let a fast bullet skip straight through a small enemy between two frames.
 * Motion is now per second (scaled by the frame delta) and hits are tested
 * against the segment the bullet swept this frame.
 */

export interface Vec3Like {
  x: number
  y: number
  z: number
}

/** World units per second. Matches the old 14 units/frame at 60 fps. */
export const BULLET_SPEED_PER_SEC = 14 * 60

/**
 * Longest single step (seconds). Only guards against a huge delta after a
 * stall (e.g. a backgrounded tab); real frame times, even ~2 fps, are below it,
 * so travel per second is the same at any normal frame rate.
 */
export const MAX_BULLET_STEP_SEC = 0.5

/** Advance `pos` along the unit vector `dir` for `dtSec` seconds. Mutates and returns `pos`. */
export function stepBullet(pos: Vec3Like, dir: Vec3Like, speedPerSec: number, dtSec: number): Vec3Like {
  const dt = Math.min(Math.max(dtSec, 0), MAX_BULLET_STEP_SEC)
  const d = speedPerSec * dt
  pos.x += dir.x * d
  pos.y += dir.y * d
  pos.z += dir.z * d
  return pos
}

/**
 * Where along the segment a→b (0..1, its point nearest centre c) it passes within sqrt(radiusSq) of c, or -1 when it
 * misses: a lower value is met first, which is how an ice statue (#1381) takes the shot before the enemy behind it.
 */
export function segmentHitAt(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  radiusSq: number,
): number {
  const abx = bx - ax
  const aby = by - ay
  const abz = bz - az
  const acx = cx - ax
  const acy = cy - ay
  const acz = cz - az
  const lenSq = abx * abx + aby * aby + abz * abz
  let t = lenSq > 0 ? (acx * abx + acy * aby + acz * abz) / lenSq : 0
  if (t < 0) t = 0
  else if (t > 1) t = 1
  const dx = acx - abx * t
  const dy = acy - aby * t
  const dz = acz - abz * t
  return dx * dx + dy * dy + dz * dz < radiusSq ? t : -1
}

/**
 * The squared distance from centre c to the segment a→b (scalar arguments, so the per-frame loop never allocates).
 */
export function segmentDistanceSq(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
): number {
  const abx = bx - ax
  const aby = by - ay
  const abz = bz - az
  const acx = cx - ax
  const acy = cy - ay
  const acz = cz - az
  const lenSq = abx * abx + aby * aby + abz * abz
  let t = lenSq > 0 ? (acx * abx + acy * aby + acz * abz) / lenSq : 0
  if (t < 0) t = 0
  else if (t > 1) t = 1
  const dx = acx - abx * t
  const dy = acy - aby * t
  const dz = acz - abz * t
  return dx * dx + dy * dy + dz * dz
}

/** A hit sphere that may be ice in a shot's way: any collision target is one. */
export interface IceCandidate {
  kind?: string
  radiusSq: number
  getPosition(): { x: number; y: number; z: number }
}

/** Where along its segment `nearestIceOnSegment`'s last answer was met (0..1), or -1 when it found none. */
export const iceMet = { at: -1 }

/**
 * Flash Freeze (#1381), the one rule for "ice is in the way": the index of the nearest standing statue (`kind: 'statue'`;
 * a statue is registered only while it stands) the segment a→b crosses before `before` (0..1 along it), its hit sphere
 * scaled by `hitScale`, or -1. Where it was met goes to `iceMet.at`. The bullet pool calls it for every bullet step and
 * the e2e player for its eye→victim line, so a shot and the pacing player meet the same ice.
 */
export function nearestIceOnSegment(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  targets: readonly IceCandidate[],
  hitScale: number,
  before: number,
): number {
  let best = -1
  let bestAt = before
  const scaleSq = hitScale * hitScale
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i]
    if (target.kind !== 'statue') continue
    const pos = target.getPosition()
    const at = segmentHitAt(ax, ay, az, bx, by, bz, pos.x, pos.y, pos.z, target.radiusSq * scaleSq)
    if (at >= 0 && at < bestAt) {
      best = i
      bestAt = at
    }
  }
  iceMet.at = best >= 0 ? bestAt : -1
  return best
}

/** Piercing (#185): the targets a bullet has hit, so one it is still inside next frame is not hit again. */
export interface PierceState<T> {
  pierce: number
  hitCount: number
  hitTargets: (T | null)[]
}

export function hasHit<T>(p: PierceState<T>, target: T): boolean {
  for (let i = 0; i < p.hitCount; i++) if (p.hitTargets[i] === target) return true
  return false
}

/** Whether none of the bullet's hits so far is one `counts` (accuracy, #629: a bystander's isn't). */
export function noCountedHit<T>(p: PierceState<T>, counts: (target: T) => boolean): boolean {
  for (let i = 0; i < p.hitCount; i++) if (counts(p.hitTargets[i] as T)) return false
  return true
}

/** True when the bullet is spent. */
export function recordHit<T>(p: PierceState<T>, target: T): boolean {
  p.hitTargets[p.hitCount++] = target
  return p.hitCount >= p.pierce
}

export function resetPierce<T>(p: PierceState<T>, pierce: number): void {
  p.pierce = Math.min(pierce, p.hitTargets.length)
  for (let i = 0; i < p.hitCount; i++) p.hitTargets[i] = null
  p.hitCount = 0
}
