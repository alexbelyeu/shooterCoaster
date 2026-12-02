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
 * True if the segment a→b passes within sqrt(radiusSq) of centre c.
 * Scalar arguments so the per-frame collision loop never allocates.
 */
export function segmentHitsSphere(
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
  radiusSq: number,
): boolean {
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
  return dx * dx + dy * dy + dz * dz < radiusSq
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

/** What the collision pass reads of a target (`CollisionTarget` has more). */
export interface SegmentTarget {
  readonly id: string
  readonly kind?: string
  readonly radiusSq: number
  readonly hitThisFrame: boolean
  getPosition(): Vec3Like
}

/** What the collision pass reads of a bullet: the segment it swept this frame and its pierce state. */
export interface SegmentBullet<T> extends PierceState<T> {
  readonly prev: Vec3Like
  readonly position: Vec3Like
  readonly hitScale: number
}

/**
 * One bullet's hits this frame, in two passes: every target but a decoy, then the decoys (#1369). A decoy (a balloon's
 * reflection) only takes a bullet that no real target on the same segment spent, whatever order the targets registered
 * in: the mirrors register at mount, before the balloons they reflect. `onHit` runs before the hit is recorded (so it
 * can read the bullet's earlier hits) and must set `hitThisFrame`. `only` (the e2e hook) skips ids without that prefix.
 * Returns true when the bullet is spent.
 */
export function collideSegment<T extends SegmentTarget, B extends SegmentBullet<T>>(
  bullet: B,
  targets: readonly T[],
  only: string | null,
  onHit: (target: T, bullet: B) => void,
): boolean {
  const a = bullet.prev
  const b = bullet.position
  const scaleSq = bullet.hitScale * bullet.hitScale
  for (let pass = 0; pass < 2; pass++) {
    const decoys = pass === 1
    for (let t = 0; t < targets.length; t++) {
      const target = targets[t]
      if ((target.kind === 'decoy') !== decoys) continue
      if (target.hitThisFrame || hasHit(bullet, target)) continue
      if (only !== null && !target.id.startsWith(only)) continue
      const c = target.getPosition()
      if (!segmentHitsSphere(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, target.radiusSq * scaleSq)) continue
      onHit(target, bullet)
      if (recordHit(bullet, target)) return true
    }
  }
  return false
}
