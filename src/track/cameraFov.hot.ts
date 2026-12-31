import type { Camera, PerspectiveCamera } from 'three'

/**
 * Field-of-view helpers for the coaster camera (pure, unit-tested).
 *
 * three.js PerspectiveCamera.fov is the *vertical* FOV. With a fixed 80° vertical
 * FOV a portrait phone (aspect ~0.46) only sees ~42° horizontally, which crops
 * enemies off the sides of the track. On narrow screens we widen the vertical FOV
 * just enough to keep a minimum horizontal FOV, clamped so it never gets
 * fish-eyed. Landscape / desktop screens already exceed the minimum and keep the
 * level's base FOV unchanged.
 */

/** The coaster camera's vertical FOV (degrees) on a screen wide enough to need no widening. */
export const BASE_VERTICAL_FOV = 80
/** Horizontal FOV (degrees) that narrow screens are widened towards. */
export const MIN_HORIZONTAL_FOV = 60
/** Upper bound on the widened vertical FOV (degrees). */
export const MAX_VERTICAL_FOV = 100

const DEG = Math.PI / 180

/** Horizontal FOV (degrees) for a vertical FOV (degrees) at an aspect (w / h). */
export function horizontalFov(verticalFovDeg: number, aspect: number): number {
  return (2 * Math.atan(Math.tan((verticalFovDeg * DEG) / 2) * aspect)) / DEG
}

/** Vertical FOV (degrees) that gives a horizontal FOV (degrees) at an aspect (w / h). */
export function verticalFovFor(horizontalFovDeg: number, aspect: number): number {
  return (2 * Math.atan(Math.tan((horizontalFovDeg * DEG) / 2) / aspect)) / DEG
}

/**
 * Vertical FOV to use for a screen: the base FOV, widened on narrow screens so
 * the horizontal FOV is at least `minHorizontal`, never above `maxVertical`
 * (and never below the base). Invalid aspects fall back to the base FOV.
 */
export function fovForAspect(
  baseVerticalFov: number,
  aspect: number,
  minHorizontal = MIN_HORIZONTAL_FOV,
  maxVertical = MAX_VERTICAL_FOV,
): number {
  if (!(aspect > 0) || !Number.isFinite(aspect)) return baseVerticalFov
  if (horizontalFov(baseVerticalFov, aspect) >= minHorizontal) return baseVerticalFov
  const needed = verticalFovFor(minHorizontal, aspect)
  return Math.max(baseVerticalFov, Math.min(needed, maxVertical))
}

/** Extra vertical FOV (degrees) at top speed on the 'full' Screen-shake setting (#123). */
export const SPEED_FOV_DEG = 5
/** Further extra vertical FOV (degrees) on a steep drop, same setting (#27). */
export const DROP_FOV_DEG = 3

/** Further extra vertical FOV (degrees) deep in a tunnel (#332), same setting: the walls rush past wider. */
export const TUNNEL_FOV_DEG = 2

/** Further extra vertical FOV (degrees) at a launch's shove (#697), same setting. */
export const LAUNCH_FOV_DEG = 6

/** The most the kicks together add: the smoke's cap. */
export const MAX_FOV_KICK_DEG = SPEED_FOV_DEG + DROP_FOV_DEG + TUNNEL_FOV_DEG + LAUNCH_FOV_DEG

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(Math.max(v, 0), 1) : 0)

/** `fovForAspect`'s FOV plus the speed, drop, tunnel and launch kicks × `scale` (Screen shake), never past `maxVertical`, so portrait screens at the cap keep theirs. */
export function fovWithSpeed(
  screenFov: number,
  speedNorm: number,
  scale: number,
  drop = 0,
  tunnel = 0,
  launch = 0,
  maxVertical = MAX_VERTICAL_FOV,
): number {
  const kick = (SPEED_FOV_DEG * clamp01(speedNorm) + DROP_FOV_DEG * clamp01(drop) + TUNNEL_FOV_DEG * clamp01(tunnel)
    + LAUNCH_FOV_DEG * clamp01(launch)) * clamp01(scale)
  return Math.max(screenFov, Math.min(screenFov + kick, maxVertical))
}

/** A view taller than it is wide: an upright phone. */
export function isNarrow(camera: Camera): boolean {
  return (camera as PerspectiveCamera).aspect < 1
}

/** An upright view that keeps about the base vertical FOV: a tablet, which sees less height than a phone. */
export function isLowUpright(camera: Camera): boolean {
  return isNarrow(camera) && (camera as PerspectiveCamera).aspect > 0.6
}
