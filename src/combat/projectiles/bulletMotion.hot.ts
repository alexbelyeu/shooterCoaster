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
export const BULLET_LIFETIME_MS = 5000
/** Room for every bullet one gun can have in the air, whichever it is (`bulletMotion.test.ts`). */
export const BULLETS_PER_GUN = 350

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
 * The squared distance from centre c to the segment a→b; where along it (0..1) the nearest point lies goes to
 * `nearestAt`. Scalar arguments so the per-frame collision loop never allocates.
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
  nearestAt = t
  return dx * dx + dy * dy + dz * dz
}

let nearestAt = 0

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
  return segmentDistanceSq(ax, ay, az, bx, by, bz, cx, cy, cz) < radiusSq ? nearestAt : -1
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
  /** A piece of scenery answered it (#2688): it has counted as a hit. */
  answered: boolean
}

const isWeakPoint = (t: SegmentTarget) => t.weakPoint === true

export function hasHit<T>(p: PierceState<T>, target: T): boolean {
  for (let i = 0; i < p.hitCount; i++) if (p.hitTargets[i] === target) return true
  return false
}

/** Whether none of the bullet's hits so far is one `counts` (accuracy, #629: a bystander's isn't). */
export function noCountedHit<T>(p: PierceState<T>, counts: (target: T) => boolean): boolean {
  for (let i = 0; i < p.hitCount; i++) if (counts(p.hitTargets[i] as T)) return false
  return true
}

/** Whether the bullet's next hit is the one that counts for accuracy: one a shot, on a target or on scenery (#2688). */
export function countsAsHit<T>(p: PierceState<T>, counts: (target: T) => boolean): boolean {
  return !p.answered && noCountedHit(p, counts)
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
  p.answered = false
}

/** What the collision pass reads of a target (`CollisionTarget` has more). */
export interface SegmentTarget {
  readonly id: string
  readonly weakPoint?: true
  readonly kind?: string
  readonly radiusSq: number
  readonly hitThisFrame: boolean
  getPosition(): Vec3Like
}

/** What the collision pass reads of a bullet: the segment it swept this frame and its pierce state. */
export interface SegmentBullet<T> extends PierceState<T> {
  /** A world's gun (#2411), the one with a `shot`, takes one boss weak point at most, however many targets it goes through. */
  readonly weapon?: { readonly hitWidth?: number; readonly shot?: { readonly kind: string; readonly ice?: true } }
  readonly prev: Vec3Like
  readonly position: Vec3Like
  readonly hitScale: number
}

/** How much wider than its own hit radius a target is to this gun: only a plain enemy is. */
export function hitWidthOn(target: Pick<SegmentTarget, 'kind' | 'weakPoint'>, weapon: { readonly hitWidth?: number } | undefined): number {
  return target.kind || target.weakPoint ? 1 : (weapon?.hitWidth ?? 1)
}

/** How far along its segment (0..1) `collideSegment`'s last bullet got: where it was spent, or 1 when it flew on. */
export const stopped = { at: 1 }

/**
 * One bullet's hits this frame, in two passes: every target but a decoy, then the decoys (#1369). A decoy (a balloon's
 * reflection) only takes a bullet that no real target on the same segment spent, whatever order the targets registered
 * in: the mirrors register at mount, before the balloons they reflect. `onHit` runs before the hit is recorded (so it
 * can read the bullet's earlier hits) and must set `hitThisFrame`. `only` (the e2e hook) skips ids without that prefix.
 * Flash Freeze (#1381), when `iceStands`: the nearest ice statue the segment crosses takes the shot, piercing or not;
 * nothing behind it is hit. A statue another bullet hit this frame still stands in the way: it shatters once, but stops
 * both. A test's `only` bullet passes through ice, which isn't the target it names. To an `ice` shot (#2425) a statue is a target like any other.
 * A bystander (#1391) or shield (#1889) the segment crosses is hit only if nothing else is: a shot at a pest beside a climber
 * hits the pest, one at the Golden Blimp's gas cell past its shut hatch hits the cell. A world's gun never hits a bystander (#2425).
 * Returns true when the bullet is spent; where goes to `stopped.at`.
 */
export function collideSegment<T extends SegmentTarget, B extends SegmentBullet<T>>(
  bullet: B,
  targets: readonly T[],
  only: string | null,
  onHit: (target: T, bullet: B) => void,
  iceStands = false,
): boolean {
  const a = bullet.prev
  const b = bullet.position
  const scaleSq = bullet.hitScale * bullet.hitScale
  const shot = bullet.weapon?.shot
  const iceIndex = iceStands && !shot?.ice && only === null ? nearestIceOnSegment(a.x, a.y, a.z, b.x, b.y, b.z, targets, bullet.hitScale, 2) : -1
  const iceAt = iceIndex >= 0 ? iceMet.at : 2
  let spared = -1
  let sparedAt = 1
  stopped.at = 1
  for (let pass = 0; pass < 2; pass++) {
    const decoys = pass === 1
    for (let t = 0; t < targets.length; t++) {
      const target = targets[t]
      if ((target.kind === 'statue' && !shot?.ice) || (target.kind === 'decoy') !== decoys) continue
      if (target.hitThisFrame || hasHit(bullet, target)) continue
      if (target.weakPoint && shot && !noCountedHit(bullet, isWeakPoint)) continue
      if (only !== null && !target.id.startsWith(only)) continue
      const c = target.getPosition()
      const width = hitWidthOn(target, bullet.weapon)
      const at = segmentHitAt(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, target.radiusSq * scaleSq * width * width)
      if (at < 0 || at > iceAt) continue
      if (target.kind === 'bystander' || target.kind === 'shield') {
        if (!shot || target.kind === 'shield') {
          spared = t
          sparedAt = at
        }
        continue
      }
      onHit(target, bullet)
      if (recordHit(bullet, target)) {
        stopped.at = at
        return true
      }
    }
  }
  if (spared >= 0 && !targets[spared].hitThisFrame) {
    onHit(targets[spared], bullet)
    if (recordHit(bullet, targets[spared])) {
      stopped.at = sparedAt
      return true
    }
  }
  if (iceIndex < 0) return false
  const ice = targets[iceIndex]
  if (!ice.hitThisFrame) {
    onHit(ice, bullet)
    recordHit(bullet, ice)
  }
  stopped.at = iceAt
  return true
}
