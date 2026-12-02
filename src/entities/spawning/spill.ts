import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

/**
 * A wave spilled from a moving landmark (#1372: prize balloons flung from level 1's runaway Ferris wheel): the biome says where
 * its rim stands at the ride distance the wave arrives, and each member flies out from a point on the upper half of it to its
 * spot beyond.
 */

/** A vertical ring in world units: its centre, radius and its plane's horizontal direction (unit). */
export interface SpillRing {
  x: number
  y: number
  z: number
  radius: number
  dirX: number
  dirZ: number
}

/** Where the ring stands at ride distance `ridden`, filled into `out` (`BiomeDefinition.spill`). */
export type SpillSource = (ridden: number, out: SpillRing) => SpillRing

/** Seeded at load: radians round the ring's upper half, and how far out past the rim. */
export interface SpillSlot {
  angle: number
  out: number
}

/** Only the upper half: a member flung from the bottom of the rim would start in the ground. */
const ARC = { from: 0.08 * Math.PI, to: 0.92 * Math.PI }
/** Past the rim; alternate members twice as far, so neighbours never share one aim-assist circle. */
const OUT = { near: 45, far: 110, jitter: 20 }
export const SPILL_ENTRY_SECONDS = 1.1

/** One per even step round the arc, jittered inside it, near and far in turn. */
export function spillSlots(count: number, rng: Rng): SpillSlot[] {
  return Array.from({ length: count }, (_, i) => ({
    angle: ARC.from + ((i + rng.range(0.25, 0.75)) / count) * (ARC.to - ARC.from),
    out: (i % 2 ? OUT.far : OUT.near) + rng.range(0, OUT.jitter),
  }))
}

function ringPoint(ring: SpillRing, angle: number, radius: number): Vec3 {
  const c = Math.cos(angle) * radius
  return { x: ring.x + ring.dirX * c, y: ring.y + Math.sin(angle) * radius, z: ring.z + ring.dirZ * c }
}

/** Each slot's spot, and the point on the rim it flies out from. */
export function placeSpill(ring: SpillRing, slots: readonly SpillSlot[]): { position: Vec3; from: Vec3 }[] {
  return slots.map(({ angle, out }) => ({ position: ringPoint(ring, angle, ring.radius + out), from: ringPoint(ring, angle, ring.radius) }))
}
