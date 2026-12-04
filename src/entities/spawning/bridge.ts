import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

/**
 * A wave that crosses a biome's bridge deck (#1417: level 8's rope bridge, `biomes/jungle/ropeBridge.ts`): each member is
 * seeded a spot on the deck, `u` along it from the near end (0) to the far one (1), `v` across it (-1 .. 1).
 */
export interface BridgeSlot {
  u: number
  v: number
}

/** The deck a `bridge` wave crosses (`BiomeDefinition.bridge`): a spot on it at rest, into `out`, where its member first stands. */
export interface BridgeSpec {
  restPoint: (slot: BridgeSlot, out: Vec3) => Vec3
}

/** Spread along the deck's far 70%, alternating sides, so a cut never drops one aim-assist circle's worth (`challenge`'s bunching). */
export function bridgeSlots(count: number, rng: Rng): BridgeSlot[] {
  return Array.from({ length: count }, (_, i) => ({
    u: 0.3 + (0.65 * (i + rng.range(0.2, 0.8))) / count,
    v: (i % 2 ? 1 : -1) * rng.range(0.15, 0.45),
  }))
}
