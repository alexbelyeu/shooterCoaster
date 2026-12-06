import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import type { SlipSite, SlipSlot } from '../biomes/desert/duneSlip'

/** What the shared spawner needs of a `slip` wave (`BiomeDefinition.slip`): the desert's rules reach it as a spec, never an import. */
export interface SlipRules {
  slots: (count: number, rng: Rng) => SlipSlot[]
  place: (site: SlipSite, slots: readonly SlipSlot[], groundFn: (x: number, z: number) => number) => Vec3[]
  /** The ids of the pack the slide buries (`duneSlip.hot.ts`), refilled when the wave activates. */
  pack: Set<string>
}
