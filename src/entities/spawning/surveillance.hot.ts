/**
 * Spotted! (#1404), level 7's surveillance net, the per-frame half: the spotter's beam sweeping across the car, whether it
 * is on the car, and a blind drone's drift. The squad's state and its rules are `surveillance.ts`. No allocations: every
 * drone of a squad calls these each frame (`sc/no-hot-path-alloc`).
 */
import { smoothstep } from '@/utils/ease'
import type { Vec3 } from '@/utils/vec3'

/**
 * The beam: `halfAngle` (radians), the cone that finds the car; `drawHalfAngle`, the wider cone drawn, so it reads as a
 * shaft across the frame; `length`, how long it is drawn; `lift`, how far (radians) it pitches up over the car once swept
 * `liftYaw` off it, so a beam sweeping beside the car shows over the rooftops rather than into the towers.
 */
export const BEAM = { halfAngle: 0.1, drawHalfAngle: 0.12, length: 1600, lift: 0.75, liftYaw: 0.25 } as const

/** How a blind drone drifts off its spot: `reach` sideways and `sink` down, most of it in its first `seconds`. */
export const BLIND_DRIFT = { reach: 70, sink: 45, seconds: 2.5 } as const

/** The sweep's yaw off the bearing to the car (radians) at game second `t`: `amp` either way, once every `period` s. */
export function sweepYaw(amp: number, period: number, phase: number, t: number): number {
  return amp * Math.sin((2 * Math.PI * t) / period + phase)
}

/**
 * The beam's unit direction from the lamp, into `out`: the bearing to the car turned `yaw` about the vertical, pitched
 * at it within `BEAM.halfAngle` of the car and up by as much as `BEAM.lift` as it swings `BEAM.liftYaw` away, over the
 * rooftops. `yaw` 0 is the beam locked on the car.
 */
export function aimBeam(lamp: Vec3, car: Vec3, yaw: number, out: Vec3): Vec3 {
  const dx = car.x - lamp.x
  const dz = car.z - lamp.z
  const h = Math.hypot(dx, dz)
  const lift = BEAM.lift * smoothstep((Math.abs(yaw) - BEAM.halfAngle) / (BEAM.liftYaw - BEAM.halfAngle))
  const pitch = Math.atan2(car.y - lamp.y, h) + lift
  const bearing = Math.atan2(dx, dz) + yaw
  const c = Math.cos(pitch)
  out.x = Math.sin(bearing) * c
  out.y = Math.sin(pitch)
  out.z = Math.cos(bearing) * c
  return out
}

/** The car is inside the beam's cone: within `BEAM.halfAngle` of its axis `dir` (a unit vector) and within its length. */
export function beamOnCar(lamp: Vec3, dir: Vec3, car: Vec3): boolean {
  const dx = car.x - lamp.x
  const dy = car.y - lamp.y
  const dz = car.z - lamp.z
  const d = Math.hypot(dx, dy, dz)
  if (d === 0 || d > BEAM.length) return false
  return dx * dir.x + dy * dir.y + dz * dir.z >= d * Math.cos(BEAM.halfAngle)
}

/**
 * A blind drone's drift `age` s after its squad went blind, into `out` (added to its spot): it eases out along `heading`
 * (radians about the vertical) and sinks, then hangs there.
 */
export function blindDrift(age: number, heading: number, out: Vec3): Vec3 {
  const k = age <= 0 ? 0 : 1 - Math.exp(-age / (BLIND_DRIFT.seconds / 3))
  out.x = Math.sin(heading) * BLIND_DRIFT.reach * k
  out.y = -BLIND_DRIFT.sink * k
  out.z = Math.cos(heading) * BLIND_DRIFT.reach * k
  return out
}
