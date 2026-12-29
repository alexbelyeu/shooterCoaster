import type * as THREE from 'three'
import { BALLOON_SPLIT } from '@/levels/balloonSplit'

/**
 * A balloon animal's loose balloons in flight (#1608): they burst apart across the rider's view from the pop, so no two share
 * an aim circle even in its first frame (#1913), then drift out round the ground and climb out of the frame. Ages are game seconds since the pop.
 */
export const LOOSE_FLIGHT = {
  /** Game seconds from the pop until a loose balloon is out of view and gone. */
  seconds: 2.6,
  /** A loose balloon's size against a wave balloon's: drawn, hit and burst at this scale. */
  scale: 0.6,
  /** Units across the rider's view each starts from the pop: along the dog's body, its ends 140 apart. */
  burst: 70,
  /** Its height: half its width, so the top one isn't thrown out of the frame. */
  lift: 35,
  /** Units a second outward, and up at the pop. */
  out: 170,
  rise: 90,
  /** Units a second² the climb gathers. */
  climb: 220,
  /** Bob along its heading: half-width in units, radians a second. */
  wobble: 10,
  wobbleRate: 7,
} as const

/** Loose balloon `i`'s place `age` s after its animal popped at `origin`; `side` is the level unit vector across the rider's view at the pop. */
export function loosePosition(out: THREE.Vector3, origin: THREE.Vector3, side: THREE.Vector3, i: number, heading: number, age: number): THREE.Vector3 {
  const burst = LOOSE_FLIGHT.burst
  const lift = LOOSE_FLIGHT.lift
  const speed = LOOSE_FLIGHT.out
  const rise = LOOSE_FLIGHT.rise
  const climb = LOOSE_FLIGHT.climb
  const wobble = LOOSE_FLIGHT.wobble
  const wobbleRate = LOOSE_FLIGHT.wobbleRate
  const a = heading + (i * Math.PI * 2) / BALLOON_SPLIT.loose
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const r = speed * age + wobble * Math.sin(age * wobbleRate + i)
  const across = cos * (burst + r)
  const toward = sin * r
  out.x = origin.x + side.x * across - side.z * toward
  out.z = origin.z + side.z * across + side.x * toward
  out.y = origin.y + sin * lift + rise * age + 0.5 * climb * age * age
  return out
}

export function looseEscaped(age: number): boolean {
  return age >= LOOSE_FLIGHT.seconds
}
