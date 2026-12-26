/** Screen placement, aim and recoil tuning for the first-person weapon (#65). Pure, so it runs in plain Node tests. */
import type { WeaponId } from './weapons/weaponTypes'
import { smoothstep } from '@/utils/ease'

export interface WeaponLayout {
  /** Gun pivot, CSS px from the viewport's top-left. */
  x: number
  y: number
  /** Screen size of one model unit at the pivot depth, CSS px. */
  unitPx: number
}

/**
 * Fractions of the viewport's short side: pivot distance from the right / bottom
 * edges and one model unit. Portrait sits high enough that the gun clears the bottom
 * row (pause, combo meter, mute) at any aim on phones 320 px wide and up (#223).
 */
export const WEAPON_LANDSCAPE = { right: 0.5, bottom: 0.2, unit: 0.28 }
export const WEAPON_PORTRAIT = { right: 0.2, bottom: 0.54, unit: 0.28 }

/**
 * Landscape (#1079): how far the gun's projected box reaches left or right of its pivot at any
 * on-screen aim (fraction of the short side; 0.26 measured at 1280x720, the screen's top-left
 * corner and bottom edge), and the bottom row it must clear in CSS px: half the widest combo
 * meter (tier 3 "combo lost", 232 px, centred) and the mute button's corner (69 px + 16 px inset).
 * At 1280x720 the default pivot left a top-left aim's gun touching a 5x meter.
 * A view wider than 16:9 stretches the gun toward the middle, so its reach to the left grows with the
 * aspect (`leftReach`): at 844x390 it came 16 px inside
 * the room kept for "combo lost" (#2710).
 */
export const WEAPON_REACH = 0.27
export const COMBO_HALF_PX = 130
export const CORNER_BUTTON_PX = 90
/**
 * Smallest landscape gun, as a fraction of its full size (#1083). Where the row between the meter
 * and the corner is narrower than the gun's full reach both ways (4:3 and squarer windows, small
 * landscape phones), the gun shrinks to fit it, down to this: 1024x768 needs 0.70. Squarer still
 * (800x600) keeps this size and may touch the meter: a smaller gun stops reading as the gun.
 */
export const WEAPON_MIN_FIT = 0.7

/** How far the gun's box reaches left of its pivot, as a fraction of the short side. */
const leftReach = (aspect: number) => WEAPON_REACH * Math.max(1, aspect / (16 / 9))

/** Min on-screen heading from straight up (rad): pointing straight up, the gun is seen end-on. */
export const WEAPON_MIN_TILT = 0.15
/** Max heading from straight up (rad) for aims below the pivot. */
export const WEAPON_MAX_TILT = (2 * Math.PI) / 3
/** Min pivot→aim distance (fraction of the short side); closer aims would point the gun into the screen. */
export const WEAPON_MIN_AIM_DIST = 0.4

/**
 * Where the gun points on screen (px): the aim point, with its heading from the
 * pivot clamped to [WEAPON_MIN_TILT, WEAPON_MAX_TILT] on the same side and its
 * distance at least `minDistPx`. Distance changes keep the heading, so the
 * barrel and the tracer stay collinear.
 */
export function clampWeaponAim(
  pivotX: number, pivotY: number, aimX: number, aimY: number, minDistPx: number,
  out: { x: number; y: number },
): { x: number; y: number } {
  const dx = aimX - pivotX
  const up = pivotY - aimY
  const heading = Math.atan2(dx, up)
  const side = heading > 0 ? 1 : -1
  const h = side * Math.min(Math.max(Math.abs(heading), WEAPON_MIN_TILT), WEAPON_MAX_TILT)
  const dist = Math.hypot(dx, up)
  if (h === heading && dist >= minDistPx) {
    out.x = aimX
    out.y = aimY
    return out
  }
  const d = Math.max(dist, minDistPx, 1)
  out.x = pivotX + Math.sin(h) * d
  out.y = pivotY - Math.cos(h) * d
  return out
}

export function weaponLayout(width: number, height: number, out: WeaponLayout): WeaponLayout {
  const w = Math.max(1, width)
  const h = Math.max(1, height)
  const m = Math.min(w, h)
  const p = h > w ? WEAPON_PORTRAIT : WEAPON_LANDSCAPE
  out.x = w - m * p.right
  let fit = 1
  if (p === WEAPON_LANDSCAPE) {
    // Right of the combo meter, shrunk to the row where it is short; never left of the default pivot.
    const left = m * leftReach(w / h)
    const right = m * WEAPON_REACH
    fit = Math.min(1, Math.max(WEAPON_MIN_FIT, (w / 2 - (COMBO_HALF_PX + CORNER_BUTTON_PX)) / (left + right)))
    out.x = Math.max(out.x, Math.min(w / 2 + COMBO_HALF_PX + left * fit, w - CORNER_BUTTON_PX - right * fit))
  }
  out.y = h - m * p.bottom
  out.unitPx = m * p.unit * fit
  return out
}

/** World units per model unit at the default depth. */
export const WEAPON_WORLD_SCALE = 3
/** Closest pivot depth; the camera near plane is 1. */
export const WEAPON_MIN_DEPTH = 2.6

export interface WeaponDepth {
  /** Pivot depth, camera space, positive. */
  depth: number
  /** World units per model unit. */
  scale: number
}

/** Pivot depth and scale that make one model unit `unitPx` tall at vertical FOV `fovDeg`. */
export function weaponDepth(unitPx: number, heightPx: number, fovDeg: number, out: WeaponDepth): WeaponDepth {
  const tanHalf = Math.tan(((fovDeg || 80) * Math.PI) / 360)
  const worldPerPxAtUnitDepth = (2 * tanHalf) / Math.max(1, heightPx)
  out.depth = Math.max(WEAPON_MIN_DEPTH, WEAPON_WORLD_SCALE / (unitPx * worldPerPxAtUnitDepth))
  out.scale = unitPx * worldPerPxAtUnitDepth * out.depth
  return out
}

export const WEAPON_RECOIL_MS = 110
export const WEAPON_RECOIL_BACK = 0.12 // model units
export const WEAPON_RECOIL_PITCH = 0.16 // radians
/** Recoil kick per weapon (a world's gun: `WORLD_GUN_RECOIL`): the rapid gun's lighter shots kick less. */
export const WEAPON_RECOIL_SCALE: Partial<Record<WeaponId, number>> = { blaster: 1, spread: 1.3, rapid: 0.55, piercing: 1.15 }
export const WORLD_GUN_RECOIL = 1.4
export const TRACER_MS = 90
/** Tracer length, world units along the shot ray. */
export const TRACER_RANGE = 160
/** How long (game ms) the gun keeps pointing at the last shot before following the pointer again. */
export const SHOT_AIM_HOLD_MS = 300

type Vec3 = { x: number; y: number; z: number }

/**
 * The axis (camera space, unit) the recoil kick turns the barrel about: square to the barrel and to
 * the view ray through the pivot, so the kicked muzzle stays on the barrel's screen line and the
 * tracer still leaves along it (#893: a kick about the gun's own x axis swung a held shot's barrel
 * up to 32° off its tracer). A positive turn lifts the muzzle off the view ray. False (and `out`
 * untouched) when the barrel lies along the view ray.
 */
export function recoilKickAxis(barrel: Vec3, pivot: Vec3, out: Vec3): boolean {
  const x = pivot.y * barrel.z - pivot.z * barrel.y
  const y = pivot.z * barrel.x - pivot.x * barrel.z
  const z = pivot.x * barrel.y - pivot.y * barrel.x
  const len = Math.hypot(x, y, z)
  if (len < 1e-9) return false
  out.x = x / len
  out.y = y / len
  out.z = z / len
  return true
}

/** Recoil envelope 1 → 0 from the remaining time (smoothstep). */
export function recoilEnvelope(remainingMs: number): number {
  return smoothstep(remainingMs / WEAPON_RECOIL_MS)
}
