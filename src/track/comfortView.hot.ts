/** Reduced camera motion (#1823): the ride's view kept upright, yawing and pitching along the track but never rolling. */

import type { Vec3Like } from './cameraRig.hot'

/** The steepest the held view pitches (degrees): short of vertical, where a world-up view has no heading. */
export const COMFORT_MAX_PITCH_DEG = 60

/**
 * Below this horizontal share the look is near vertical and the heading holds; from `HEADING_FULL` it follows the look. A loop
 * that lets the car out to one side leans that much at the vertical (level 1's: 0.09), and a heading that follows the lean
 * swings round and comes out backwards (#2557).
 */
const HEADING_HOLD = 0.12
const HEADING_FULL = 0.3

const DEG = Math.PI / 180

/** The held view's compass heading, a unit vector on the ground plane. */
export interface ComfortHeading {
  x: number
  z: number
  set: boolean
}

export function createComfortHeading(): ComfortHeading {
  // eslint-disable-next-line sc/no-hot-path-alloc -- cold: once per camera mount
  return { x: 0, z: 1, set: false }
}

export function resetComfortHeading(heading: ComfortHeading): ComfortHeading {
  heading.set = false
  return heading
}

export function viewUp(seatUp: Vec3Like, reduced: boolean, out: Vec3Like): Vec3Like {
  if (reduced) {
    out.x = 0
    out.y = 1
    out.z = 0
  } else {
    out.x = seatUp.x
    out.y = seatUp.y
    out.z = seatUp.z
  }
  return out
}

/**
 * `look` with the horizon held. Over a loop's top the look faces backwards: a heading that would reverse is taken
 * mirrored, so the view tips up, levels and tips down instead of a world-up `lookAt` swinging 180° at the vertical.
 */
export function comfortLook(look: Vec3Like, heading: ComfortHeading, out: Vec3Like): Vec3Like {
  let hx = look.x
  let hz = look.z
  const m = Math.hypot(hx, hz)
  if (m > 1e-6) {
    hx /= m
    hz /= m
    if (!heading.set) {
      heading.x = hx
      heading.z = hz
      heading.set = m > HEADING_HOLD
    } else {
      if (hx * heading.x + hz * heading.z < 0) {
        hx = -hx
        hz = -hz
      }
      const w = Math.min(Math.max((m - HEADING_HOLD) / (HEADING_FULL - HEADING_HOLD), 0), 1)
      const x = heading.x + (hx - heading.x) * w
      const z = heading.z + (hz - heading.z) * w
      const n = Math.hypot(x, z)
      if (n > 1e-6) {
        heading.x = x / n
        heading.z = z / n
      }
    }
  }
  const limit = COMFORT_MAX_PITCH_DEG * DEG
  const pitch = Math.min(Math.max(Math.asin(Math.min(Math.max(look.y, -1), 1)), -limit), limit)
  const c = Math.cos(pitch)
  out.x = heading.x * c
  out.y = Math.sin(pitch)
  out.z = heading.z * c
  return out
}
