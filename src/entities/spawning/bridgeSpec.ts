import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

/**
 * What the spawner knows of a biome's rope bridge (#1417, `BiomeDefinition.bridge`): types only, so the core never imports the
 * jungle's `ropeBridge.ts` and it ships in the world's own chunk.
 */

/** Where a bridge wave's member stands, seeded at load: `u` along the deck, `v` across it. */
export interface BridgeSlot {
  u: number
  v: number
}

export interface BridgeSpec {
  /** `count` spots along the deck, seeded. */
  slots: (count: number, rng: Rng) => BridgeSlot[]
  /** A point on the deck at rest, into `out`. */
  restPoint: (slot: BridgeSlot, out: Vec3) => Vec3
}
