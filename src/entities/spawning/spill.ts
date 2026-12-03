import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

/**
 * A wave spilled from a moving landmark (#1372: prize balloons flung from level 1's runaway Ferris wheel): the biome says where
 * its rim stands at the ride distance the wave arrives, and each member flies out from a point on the upper half of it to its
 * spot in a fan facing the rider, part of the way toward them.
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

/** Seeded at load: radians round the fan's upper half, and how far out past the rim. */
export interface SpillSlot {
  angle: number
  out: number
}

/** Only the upper half: a member flung from the bottom of the rim would start in the ground. */
const ARC = { from: 0.08 * Math.PI, to: 0.92 * Math.PI }
/**
 * Past the rim; alternate members three times as far, so neighbours never share one aim-assist circle. The level's next spill
 * wave sits half a step round at the distance between, so a second handful thrown a second later fills the first one's gaps.
 */
const OUT = { near: 50, mid: 110, far: 170, jitter: 10 }
/**
 * The fan's share of the way from the hub to the rider, its plane facing them: a wheel a kilometre off left its balloons in
 * one clump round its hub (#1372's first review: ten in one aim-assist circle at 34 s); flung toward the track, the fan
 * spreads over three times the view. Never nearer the rider than `MIN_RANGE`.
 */
const PULL = 0.65
const MIN_RANGE = 150
export const SPILL_ENTRY_SECONDS = 1.6

/** One per even step round the arc, near and far in turn (the level's odd spill waves between); `nth` counts its spill waves. */
export function spillSlots(count: number, nth: number, rng: Rng): SpillSlot[] {
  const odd = nth % 2 === 1
  return Array.from({ length: count }, (_, i) => ({
    angle: ARC.from + ((i + 0.3 + (odd ? 0.5 : 0) + rng.range(0, 0.15)) / (count + 0.5)) * (ARC.to - ARC.from),
    out: (odd ? OUT.mid : i % 2 ? OUT.far : OUT.near) + rng.range(0, OUT.jitter),
  }))
}

/** Each slot's spot in a fan facing `rider`, pulled toward them from the ring, and the point on the rim it flies out from. */
export function placeSpill(ring: SpillRing, slots: readonly SpillSlot[], rider: Vec3): { position: Vec3; from: Vec3 }[] {
  const dx = rider.x - ring.x
  const dy = rider.y - ring.y
  const dz = rider.z - ring.z
  const flat = Math.hypot(dx, dz) || 1
  const t = Math.max(0, Math.min(PULL, 1 - MIN_RANGE / Math.hypot(dx, dy, dz)))
  // The fan's horizontal axis: square to the line of sight.
  const rightX = -dz / flat
  const rightZ = dx / flat
  return slots.map(({ angle, out }) => {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const r = ring.radius + out
    return {
      position: { x: ring.x + dx * t + rightX * c * r, y: ring.y + dy * t + s * r, z: ring.z + dz * t + rightZ * c * r },
      from: { x: ring.x + ring.dirX * c * ring.radius, y: ring.y + s * ring.radius, z: ring.z + ring.dirZ * c * ring.radius },
    }
  })
}
