import type { KillBonus } from '@/entities/enemies/killPop'
import type { EnemyWave } from '@/types/level'
import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'
import type { SlipSite, SlipSlot } from '@/levels/environments/biomes/desert/duneSlip'

/**
 * What the spawner knows of a biome's dune slip (#1364, `BiomeDefinition.slip`): the desert's rules as a spec, so the core
 * never imports `duneSlip.ts` and it ships in the world's own chunk.
 */
export interface SlipSpec {
  /** The pack's spots on the run-out, seeded at load. */
  slots: (count: number, rng: Rng) => SlipSlot[]
  /** Each slot's spot on the dune's run-out, on the ground; the ids become the pack the slide can bury, refilled each time the wave activates. */
  activate: (site: SlipSite, ids: readonly string[], slots: readonly SlipSlot[], groundFn: (x: number, z: number) => number) => Vec3[]
  /** The dune placed from the rider at the `slip` wave's start (its `spawnDelay`, level seconds), its face turned to the rider; none if no wave slips. */
  site: (table: ArcTable, speeds: RideSpeeds, waves: readonly EnemyWave[], groundFn: (x: number, z: number) => number) => SlipSite | undefined
}

/** Set while the slide buries a target (`DuneSlip.tsx` around its `processHit`): the scorpion's kill asks it for the bonus. */
export const SLIP_BURIAL: { bonus: KillBonus | null } = { bonus: null }
