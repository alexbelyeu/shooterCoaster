import type { ComponentType } from 'react'
import type { EnemyWave, LevelMechanicConfigs, LevelMechanics, TrackParams } from '@/types/level'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'
import type { AtmosphereConfig } from '@/levels/environments/atmosphere'
import type { FogModifiers } from '@/levels/environments/shared/sceneFog'
import type { PlacedTree } from '@/levels/environments/shared/treePlacement'

/**
 * Level mechanics that register themselves (#1726). A mechanic (a set piece, a bonus target, a twist) is one module in
 * its world's folder, `biomes/<biome>/mechanics/<id>.ts`, its file name its id. It exports `mechanic` (a `LevelMechanic`)
 * and adds its config type to `LevelMechanicConfigs` by declaration merging; a level opts in with `mechanics: { <id>: … }`
 * in its config. Its world's `world.ts` gathers the folder (`worldMechanics`), so the code ships in that world's chunk, and
 * `LevelScene` mounts what the level lists (`runMechanics`) through `BiomeEnvironment`. A new mechanic then edits no
 * shared file: not the level types, the scene, the environment host or the biome's Features.
 */

export type MechanicId = keyof LevelMechanicConfigs

/** What `BiomeEnvironment` hands every mechanic it mounts: the level's config for it and the world it stands in. */
export interface MechanicProps<C> {
  config: C
  /** The terrain under the props (`TerrainContext`). */
  heightFn: HeightFunction
  /** The terrain as drawn. */
  groundFn: HeightFunction
  track: ArcTable
  speeds: RideSpeeds
  atmosphere: AtmosphereConfig
  /** The scene fog's modifiers (`shared/sceneFog.ts`), for a mechanic that closes the fog in. */
  fog: FogModifiers
  /** The level's waves (a Boss Rush stage's too, though it spawns none), for a mechanic timed or placed from one of them. */
  waves: readonly EnemyWave[]
  /** The level's placed trees (`placeTrees`), for a mechanic that reaches them (the Overflow sets them alight). */
  trees: readonly PlacedTree[]
  /** The level's ride, for a mechanic placed from its track mechanics (the rope bridge's cut closes at the jump's booster). */
  trackParams: TrackParams
}

/** A mechanic module's `mechanic` export. */
export interface LevelMechanic<K extends MechanicId = never> {
  Component: ComponentType<MechanicProps<LevelMechanicConfigs[K]>>
  /** Mounted on the day ride only: the Night Rides keep their own look. */
  dayOnly?: boolean
  /** Left out of Boss Rush, whose stage is the boss alone. */
  notInBossRush?: boolean
}

/**
 * A world's mechanics by id, from its `import.meta.glob` of `./mechanics/*.ts` (`{ import: 'mechanic', eager: true }`):
 * each module's `mechanic`, typed where it is declared.
 */
export function worldMechanics(modules: Readonly<Record<string, unknown>>): Readonly<Record<string, LevelMechanic>> {
  const byId: Record<string, LevelMechanic> = {}
  for (const [path, mechanic] of Object.entries(modules)) byId[path.replace(/^.*\//, '').replace(/\.tsx?$/, '')] = mechanic as LevelMechanic
  return byId
}

/** One mechanic this run mounts, with the level's config for it. */
export interface RunMechanic {
  id: string
  mechanic: LevelMechanic
  config: unknown
}

/**
 * The mechanics a run of `levelId` mounts: those its config lists, less the day-only ones on a Night Ride and those Boss
 * Rush leaves out. A listed mechanic its world doesn't have throws: it would silently never mount.
 */
export function runMechanics(
  levelId: string,
  wanted: LevelMechanics | undefined,
  world: Readonly<Record<string, LevelMechanic>> | undefined,
  run: { bossOnly: boolean; night: boolean },
): RunMechanic[] {
  const out: RunMechanic[] = []
  for (const [id, config] of Object.entries(wanted ?? {})) {
    if (config === undefined) continue
    const mechanic = world?.[id]
    if (!mechanic) throw new Error(`${levelId}: mechanic ${id} is not in its world's mechanics/ folder`)
    if ((mechanic.dayOnly && run.night) || (mechanic.notInBossRush && run.bossOnly)) continue
    out.push({ id, mechanic, config })
  }
  return out
}

/** The configs of the mechanics a run mounts (`runMechanics`), by id: what `BiomeDefinition.standOn` reads. */
export function mountedConfigs(run: readonly RunMechanic[]): LevelMechanics {
  return Object.fromEntries(run.map((m) => [m.id, m.config])) as LevelMechanics
}
