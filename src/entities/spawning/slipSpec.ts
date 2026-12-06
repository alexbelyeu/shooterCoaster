import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import type { SlipSite, SlipSlot } from '@/levels/environments/biomes/desert/duneSlip'

/**
 * What the spawner knows of a biome's dune slip (#1364, `BiomeDefinition.slip`): the desert's rules as a spec, so the core
 * never imports `duneSlip.ts` and it ships in the world's own chunk.
 */
export interface SlipSpec {
  /** The pack's spots on the run-out, seeded at load. */
  slots: (count: number, rng: Rng) => SlipSlot[]
  /** Each slot's spot on the dune's run-out, on the ground. */
  place: (site: SlipSite, slots: readonly SlipSlot[], groundFn: (x: number, z: number) => number) => Vec3[]
  /** The ids of the pack the slide can bury, refilled each time the wave activates. */
  pack: Set<string>
}
