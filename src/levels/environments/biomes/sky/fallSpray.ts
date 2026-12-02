import type { Waterfall } from './skyLayout'

// The waterfall near miss's spray on the lens (#1276), pure: how close the camera is to the fall's sheet, and how the
// spray on the lens follows that (it beads fast as the car comes alongside and dries slowly after).

/** Full spray within `near` of the sheet, none past `far` (world units; the climb passes ~44 off it). */
export const SPRAY_RANGE = { near: 70, far: 180 } as const
/** How fast the lens wets and dries, a second: wet in ~0.3 s, dry over ~2.5 s. */
export const SPRAY_RATE = { wet: 6, dry: 0.8 } as const

/** The camera's distance from the fall's sheet: `width` wide across its facing, hanging `length` down from `top`. */
export function distanceToFall(x: number, y: number, z: number, fall: Waterfall): number {
  const dx = x - fall.x
  const dz = z - fall.z
  // The sheet's across axis (cos a, -sin a) and its facing (sin a, cos a)
  const across = dx * Math.cos(fall.yaw) - dz * Math.sin(fall.yaw)
  const out = dx * Math.sin(fall.yaw) + dz * Math.cos(fall.yaw)
  const half = fall.width / 2
  const off = across - Math.max(-half, Math.min(half, across))
  const bottom = fall.top - fall.length
  const dy = y - Math.max(bottom, Math.min(fall.top, y))
  return Math.hypot(off, out, dy)
}

/** The spray the lens is heading for at `distance` from the sheet, 0..1. */
export function sprayTarget(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - SPRAY_RANGE.near) / (SPRAY_RANGE.far - SPRAY_RANGE.near)))
  return 1 - t * t * (3 - 2 * t)
}

/** The lens's spray `dt` seconds on, from `level` towards `target`. */
export function easeSpray(level: number, target: number, dt: number): number {
  const rate = target > level ? SPRAY_RATE.wet : SPRAY_RATE.dry
  return level + (target - level) * Math.min(1, rate * dt)
}
