import type { KillBonus } from '@/entities/enemies/killPop'
import type { EnemyWave } from '@/types/level'
import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'

/** Where the dune stands: its crest's centre (on the ground there), the face's downhill direction, and the slip's level second. */
export interface SlipSite {
  x: number
  z: number
  y: number
  /** Unit, horizontal, down the face towards the ride. */
  fx: number
  fz: number
  /** The slip wave's start, in level seconds: the crack opens then. */
  at: number
}

/** The pack's slots, seeded at load: `a` along the run-out (0..1), `b` across it (-1..1), one per even step across. */
export interface SlipSlot {
  a: number
  b: number
}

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

/** A level's dune slip, resolved by the scene (`LevelScene`): the biome's rules and the dune its `slip` wave crosses the foot of. */
export interface PlacedSlip {
  spec: SlipSpec
  site: SlipSite
}

/** Set while the slide buries a target (`DuneSlip.tsx` around its `processHit`): the scorpion's kill asks it for the bonus. */
export const SLIP_BURIAL: { bonus: KillBonus | null } = { bonus: null }
