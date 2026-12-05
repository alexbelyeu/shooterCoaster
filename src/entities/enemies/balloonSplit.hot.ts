import type * as THREE from 'three'
import { BALLOON_SPLIT } from './balloonSplit'

/**
 * A balloon animal's loose balloons in flight (#1608): each leaves the pop on its own heading, a third of a turn from the
 * next, outward and climbing faster as it goes, so the bunch opens up and leaves the frame upward within
 * `BALLOON_SPLIT.seconds`. Ages are game seconds since the pop.
 */
export const LOOSE_FLIGHT = {
  /** Units a second outward, and up at the pop. */
  out: 170,
  rise: 90,
  /** Units a second² the climb gathers. */
  climb: 220,
  /** Side-to-side bob on its heading: half-width in units, radians a second. */
  wobble: 10,
  wobbleRate: 7,
} as const

/** Loose balloon `i`'s place `age` s after its animal popped at `origin`, the bunch turned by `heading` (radians). */
export function loosePosition(out: THREE.Vector3, origin: THREE.Vector3, i: number, heading: number, age: number): THREE.Vector3 {
  const { out: speed, rise, climb, wobble, wobbleRate } = LOOSE_FLIGHT
  const a = heading + (i * Math.PI * 2) / BALLOON_SPLIT.loose
  const r = speed * age + wobble * Math.sin(age * wobbleRate + i)
  out.x = origin.x + Math.cos(a) * r
  out.z = origin.z + Math.sin(a) * r
  out.y = origin.y + rise * age + 0.5 * climb * age * age
  return out
}

export function looseEscaped(age: number): boolean {
  return age >= BALLOON_SPLIT.seconds
}
