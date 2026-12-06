import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'

/**
 * What the spawner knows of a biome's Rogue Wave (#1375, `BiomeDefinition.surf`): types only, so the core never imports the
 * ocean's `rogueWave.ts` and it ships in the world's own chunk.
 */
export interface SurfSpec {
  /** `count` marks along the crest, seeded. */
  slots: (count: number, rng: Rng) => number[]
  /** Where a surfer on its mark stands in the wave's face with the rider `ridden` along the ride, into `out`. */
  pointAt: (slot: number, ridden: number, out: Vec3) => Vec3
}
