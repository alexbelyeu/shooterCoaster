/** Where a world's gun (#2411) lands besides the target its bullet met: a burst round it, or a chain from one to the next. */
import * as THREE from 'three'
import type { CollisionTarget } from './CollisionManager'
import { addShotLink } from './projectiles/shotLinks.hot'
import { blastHits } from './showstopper'
import type { Shot, WeaponType } from './weapons/weaponTypes'

/** A target on screen, in half screen heights from its middle; `r` its radius there. */
export interface ScreenSpot {
  x: number
  y: number
  r: number
  /** World units ahead of the camera. */
  depth: number
}

/** How far off the first target's level (or its plumb line) a `row` (or a `column`) still touches, in half screen heights. */
const BAND = 0.1

const _p = new THREE.Vector3()
const _from: ScreenSpot = { x: 0, y: 0, r: 0, depth: 0 }
const _spot: ScreenSpot = { x: 0, y: 0, r: 0, depth: 0 }

/** Where the camera sees a target, written to `out`; false when its centre is off the screen. */
export function screenSpot(t: Pick<CollisionTarget, 'getPosition' | 'radiusSq'>, camera: THREE.Camera, out: ScreenSpot): boolean {
  const e = camera.projectionMatrix.elements
  const depth = -_p.copy(t.getPosition()).applyMatrix4(camera.matrixWorldInverse).z
  if (depth <= 0) return false
  _p.applyMatrix4(camera.projectionMatrix)
  if (Math.abs(_p.x) > 1 || Math.abs(_p.y) > 1) return false
  out.x = (_p.x * e[5]) / e[0]
  out.y = _p.y
  out.r = (Math.sqrt(t.radiusSq) * e[5]) / depth
  out.depth = depth
  return true
}

/** Whether a gun's hit on `target` goes on to others: not off what a blast leaves alone. */
export function spreads(target: CollisionTarget, weapon: WeaponType): boolean {
  return !!weapon.shot?.reach && blastHits(target) > 0
}

/** The unhit target nearest `from` on screen within the shot's reach, at most twice as far off or as near (a speck on the horizon isn't beside it; a `from` of no depth, NaN, takes any): never a boss's weak point (one pull, one hit), nor what a blast spares. */
export function nearest(targets: readonly CollisionTarget[], from: ScreenSpot, { kind, reach = 0 }: Shot, camera: THREE.Camera): CollisionTarget | null {
  let best: CollisionTarget | null = null
  let bestGap = reach
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    if (t.hitThisFrame || t.weakPoint || blastHits(t) === 0 || !screenSpot(t, camera, _spot)) continue
    if (Math.abs(Math.log2(_spot.depth / from.depth)) > 1) continue
    const dx = Math.abs(_spot.x - from.x)
    const dy = Math.abs(_spot.y - from.y)
    if ((kind === 'row' ? dy : kind === 'column' ? dx : 0) > BAND + _spot.r) continue
    const gap = Math.hypot(dx, dy) - _spot.r
    if (gap <= bestGap) {
      best = t
      bestGap = gap
    }
  }
  return best
}

/** Flags what this frame's burst and chain hits take besides, each an ordinary hit that counts for nothing in accuracy. */
export function splashHits(targets: readonly CollisionTarget[], camera: THREE.Camera): void {
  for (let i = 0; i < targets.length; i++) {
    const first = targets[i]
    const weapon = first.splash
    if (weapon === null) continue
    first.splash = null
    const shot = weapon.shot
    if (!shot?.reach || !shot.targets || !screenSpot(first, camera, _from)) continue
    let from = first
    for (let n = 0; n < shot.targets; n++) {
      const next = nearest(targets, _from, shot, camera)
      if (!next) break
      next.hitThisFrame = true
      next.firstHitThisFrame = false
      next.hitInFrenzy = first.hitInFrenzy
      next.windReadThisFrame = false
      next.pull = null
      next.hitBy = first.hitBy
      addShotLink(from.getPosition(), next.getPosition(), weapon)
      if (shot.kind === 'chain') {
        from = next
        screenSpot(next, camera, _from)
      }
    }
  }
}
