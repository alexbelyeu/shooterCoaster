/**
 * Touch aim assist (pure, unit-tested; no three.js / React imports).
 *
 * A fingertip covers the target it is tapping and is far less precise than a
 * mouse, so a touch shot snaps to the nearest enemy whose screen position is
 * within TOUCH_ASSIST_RADIUS_PX of the touch point (≈ Apple's 44 pt minimum
 * hit target), and touch bullets get a slightly larger hit radius. Mouse and pen
 * aim are left exactly as they are: that is `normal`, the Aim assist setting's default (#1286).
 */
import type { PointerKind } from '@/input/pointerInput'
import type { CollisionTarget } from './CollisionManager'

/** Snap radius around a touch point, in CSS px. */
export const TOUCH_ASSIST_RADIUS_PX = 44
/** Hit-radius multiplier for bullets fired by touch (1 = exact). */
export const TOUCH_HIT_SCALE = 1.25
/** `strong`: the touch snap's radius, and the mouse / pen snap's (normal gives those none). */
export const STRONG_TOUCH_ASSIST_RADIUS_PX = 64
export const STRONG_MOUSE_ASSIST_RADIUS_PX = 16
/** Weapon pickups (#185) snap from a shorter reach and lose a tie to an enemy. */
export const PICKUP_ASSIST_WEIGHT = 0.6

/**
 * A target kind's reach for the snap: 0 never pulls toward it (a bystander, #518; a junction's switch, #702, so a tap meant
 * for an enemy never changes the route; a reflection, #1369: telling it from the balloon is the player's). A bonus (the
 * hidden golden target, #1304) and a prop (the sun mirror, #1362) pull like a pickup: within reach, yet a tie goes to the
 * enemy. An ice statue (#1381) never pulls: a snap meant for the enemy behind one aims at that enemy, and the ice takes the shot. A boss's shut hatch (a shield, #1889) never pulls either.
 */
export function assistWeight(kind: CollisionTarget['kind']): number {
  if (kind === 'bystander' || kind === 'switch' || kind === 'statue' || kind === 'decoy' || kind === 'shield') return 0
  return kind === 'pickup' || kind === 'bonus' || kind === 'prop' ? PICKUP_ASSIST_WEIGHT : 1
}

export type AimAssistStrength = 'off' | 'normal' | 'strong'

/** Snap radius (CSS px); 0 = no assist. The `challenge` gate (#1058) measures `normal`'s touch radius, so keep it 44. */
export function assistRadiusPx(kind: PointerKind, strength: AimAssistStrength): number {
  if (strength === 'off') return 0
  if (kind === 'touch') return strength === 'strong' ? STRONG_TOUCH_ASSIST_RADIUS_PX : TOUCH_ASSIST_RADIUS_PX
  return strength === 'strong' ? STRONG_MOUSE_ASSIST_RADIUS_PX : 0
}

/** Bullet hit-radius multiplier for a pointer kind at a strength (`off` keeps every bullet exact). */
export function hitScaleFor(kind: PointerKind, strength: AimAssistStrength): number {
  return kind === 'touch' && strength !== 'off' ? TOUCH_HIT_SCALE : 1
}

/**
 * Index of the candidate screen point nearest to (px, py) within `radiusPx`, or -1.
 * `weights` (default 1) scale each candidate's reach; a weight of 0 is never picked.
 */
export function pickAssistTarget(
  px: number,
  py: number,
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  count: number,
  radiusPx: number,
  weights?: ArrayLike<number>,
): number {
  if (!(radiusPx > 0)) return -1
  let best = -1
  let bestSq = radiusPx * radiusPx
  for (let i = 0; i < count; i++) {
    const dx = xs[i] - px
    const dy = ys[i] - py
    const w = weights ? weights[i] : 1
    if (!(w > 0)) continue
    const d = (dx * dx + dy * dy) / (w * w)
    if (d <= bestSq) {
      bestSq = d
      best = i
    }
  }
  return best
}
