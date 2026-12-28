import type * as THREE from 'three'
import { createContext, useContext, type ComponentType } from 'react'
import type { BiomeType, BossType, EnemyType, LevelRide } from '@/types/level'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { addWorldScores } from '@/audio/scores/table'
import { addWorldGun, type WorldGun } from '@/combat/weapons/worldGun'
import type { DeathLayer } from '@/effects/deathStyles'
import type { WorldMiss } from '@/effects/missPuff'
import type { EnemyProps } from '@/entities/enemies/EnemyBase'
import type { BossProps } from '@/entities/bosses/BossBase'
import type { TowCarrierProps } from '@/entities/bosses/TowCarrier'
import type { Warmable } from '@/entities/enemies/warmable'
import type { Shoal } from '@/entities/enemies/shoalFlee.hot'
import type { Vec3 } from '@/utils/vec3'
import { lazyChunk } from '@/core/staleBuild'
import { createHeightFunction, type HeightFunction, type TrackSample } from '@/utils/terrainNoise'
import type { BiomeDefinition } from './shared/types'
import type { WorldScenery } from './shared/Scenery'
import type { NightSight } from './shared/nightSight'
import type { Champion } from './shared/champion'
import type { WorldTrick } from '@/combat/trickShots'
import type { ChainLight } from './shared/chainLight.hot'
import type { WorldAmbienceDraw } from '@/audio/arcade/ambience'
import type { LevelMechanic } from '@/levels/levelMechanics'
import type { ArcTable } from '@/track/arcLength'
import type { TunnelDims } from '@/track/setPieces'
import type { TrackCurve } from '@/track/curves/TrackCurve'
import type { Junction } from '@/track/mechanics'
import type { CarLivery } from '@/track/carLivery'
import type { StationDressing } from '@/track/stationGeometry'
import type { SpanIndexRange, buildTrackSpanGeometry } from '@/track/BreakableRails'

/**
 * One world's own code (#862): its biome (decorations, features, terrain), the enemies and boss its levels spawn, and its
 * levels' rides (#960) unless the registry carries one (`LevelConfig.ride`).
 * Each is a lazy chunk of its own (`biomes/<biome>/world.ts`), fetched by the level core when a run starts (`loadWorld`),
 * so a run loads its world and never the other worlds'. Only the core imports this module: what a world shares with
 * the core is then the core's, never a chunk of its own.
 */
export interface World {
  biome: BiomeDefinition
  enemies: Partial<Record<EnemyType, ComponentType<EnemyProps>>>
  bosses: Partial<Record<BossType, ComponentType<BossProps>>>
  /** What carries the car over a track's tow when no boss fights over it (#1501: a Grand Tour stage). */
  towCarrier?: ComponentType<TowCarrierProps>
  /** The park's fireworks, for the campaign's ending over the title park (#2464). */
  Fireworks?: ComponentType<{ pads: readonly Vec3[] }>
  /** Its New Year's show over the title (#2653). */
  TitleFireworks?: ComponentType
  /**
   * What `ShaderWarmup` compiles for its enemies and boss besides the core's (`SharedEnemyAssets`): each asset module's
   * `*_WARMUP` (`warmable.ts`, #1188). Only a world's chunk imports those modules, so they load with it.
   */
  warmup: readonly Warmable[]
  /**
   * The Hall of Mirrors' maze a `mirror` tunnel draws (#1369, `track/MirrorMaze.tsx`; `TrackTunnels` mounts it): Theme
   * Park's alone, so the other worlds never download it (#1670).
   */
  MirrorMaze?: ComponentType<{ table: ArcTable; dims: TunnelDims; trackScale: number }>
  /** One shimmer over each flying-fish shoal waiting under the water (#1921, `EnemySpawner` mounts one per `shoal` wave): the ocean's alone. */
  ShoalShimmer?: ComponentType<{ shoal: Shoal }>
  /**
   * A junction's switch sign (#702, `track/TrackSwitch.tsx`; `RideMechanics` mounts one per junction): the gym's alone, so
   * the other worlds never download it (#1682).
   */
  TrackSwitch?: ComponentType<{ main: TrackCurve; junction: Junction; eyeHeight: number }>
  /**
   * A breakable span's rails (#1498, `track/BreakableRails.tsx`; `TrackMesh` builds them with `build` and mounts `Mount`,
   * which hides them once the span breaks): Sky Harbour's alone, so the other worlds never download it.
   */
  breakableRails?: {
    build: typeof buildTrackSpanGeometry
    Mount: ComponentType<{ geometry: THREE.BufferGeometry; spans: readonly { from: number; to: number }[]; ranges: readonly SpanIndexRange[] }>
  }
  /**
   * A patch for the track's rail material (`TrackMesh`): the gym's stone shader under the Medusa's stare (#1395), so
   * only that world compiles it and which rails a level gets never depends on what loaded earlier.
   */
  railShader?: <T extends THREE.Material>(material: T) => T
  /** What its Showstopper looks like (#2366): a pool slot per layer, drawn by `ParticleExplosion`. What it hits is the same everywhere. */
  showstopper: readonly DeathLayer[]
  /** The prize gun only it hands out (#2411), in the ring of its rides' second pickup; `loadWorld` puts it in `WEAPONS`. */
  gun?: WorldGun
  /** The HUD's board for the Barker's Call (#1367), on a world with a `barkerCall` level. */
  barkerBoard?: ComponentType
  /** The trick shot only its rides have (#2734); without one they call the shared ones alone. */
  trick?: WorldTrick
  /** The front of the car its riders sit in (#2765); without one they see none. */
  car?: CarLivery
  /** What stands on its station's platforms (#2860); without it they are bare. */
  station?: StationDressing
  /** What a shot that misses kicks up where it lands (#2647). */
  miss: WorldMiss
  /** What stands by its rails and answers a shot (#2688). */
  scenery?: WorldScenery
  /** What comes out only on its Night Ride (#2510); without one the night rides as the day does. */
  nightSight?: NightSight
  /** What comes out on about one ride in four (#2561, `rareSightOut`). */
  rareSight?: NightSight
  /** The big one that turns up halfway round (#2648). */
  champion?: Champion
  /** How it answers a long chain (#2619); without one a chain changes only the meter. */
  chainLight?: ChainLight
  /** Its ambience bed and details (#1446), which the SFX engine bakes into a level's bank with its own kit (`audio/arcade/ambience.ts`). */
  ambience: WorldAmbienceDraw
  /** Its levels' mechanics by id (`levels/levelMechanics.ts`, #1726): `LevelScene` mounts those a level lists. */
  mechanics?: Readonly<Record<string, LevelMechanic>>
  /** Its levels' rides by level id (`levelRide` has them once this chunk is in). */
  rides?: Readonly<Record<string, LevelRide>>
  /**
   * Its levels' music scores by level id (`audio/scores`), which `loadWorld` adds to `SCORES`: in its chunk, so the other
   * worlds' players never download them (#1682, #2684). Nothing can play a level's music before this chunk is in.
   */
  scores: Readonly<Record<string, string>>
}

/**
 * Every biome's world chunk. One literal `import()` each, so the build splits them; the `Record` makes a missing
 * world a compile error. The game reaches a biome's code only through here (`worlds.test.ts`).
 */
export const WORLD_CHUNKS: Record<BiomeType, () => Promise<{ world: World }>> = {
  themePark: () => import('./biomes/themePark/world'),
  desert: () => import('./biomes/desert/world'),
  ocean: () => import('./biomes/ocean/world'),
  arctic: () => import('./biomes/arctic/world'),
  volcanic: () => import('./biomes/volcanic/world'),
  gym: () => import('./biomes/gym/world'),
  city: () => import('./biomes/city/world'),
  jungle: () => import('./biomes/jungle/world'),
  sky: () => import('./biomes/sky/world'),
  mine: () => import('./biomes/mine/world'),
}

const worldLoaders = new Map<BiomeType, () => Promise<World>>()
const loadedWorlds = new Map<BiomeType, World>()
/** Each biome's latest load, kept once it fails: the render that suspended on it reads the rejection (#889). */
const attempts = new Map<BiomeType, Promise<World>>()
/** The biomes whose latest attempt rejected: only these does `forgetWorldFailures` drop, never one still in flight. */
const failed = new Set<BiomeType>()

/**
 * A biome's world chunk: fetched once, when a run of it starts (the loading screen asks for it as soon as the core is
 * in, `LevelScene` waits for it); a failure reloads the page, like the core's (`core/staleBuild.ts`, #888). A failed load stays
 * failed until `forgetWorldFailures`: a fresh promise on every render would keep `LevelScene` suspended for good,
 * never reaching its error boundary.
 */
export function loadWorld(biome: BiomeType): Promise<World> {
  let attempt = attempts.get(biome)
  if (attempt) return attempt
  let load = worldLoaders.get(biome)
  if (!load) {
    load = lazyChunk(() =>
      WORLD_CHUNKS[biome]().then(({ world }) => {
        loadedWorlds.set(biome, world)
        addWorldScores(world.scores)
        if (world.gun) addWorldGun(world.gun)
        return world
      }),
    )
    worldLoaders.set(biome, load)
  }
  attempt = load()
  attempts.set(biome, attempt)
  failed.delete(biome)
  attempt.catch(() => {
    if (attempts.get(biome) === attempt) failed.add(biome)
  })
  return attempt
}

/** Drop the failed loads, so the next run fetches their worlds afresh (`LevelSceneBoundary`, after it catches one). */
export function forgetWorldFailures(): void {
  for (const biome of failed) attempts.delete(biome)
  failed.clear()
}

/** The biome's world once its chunk has arrived: a level of it mounts without suspending. */
export const loadedWorld = (biome: BiomeType): World | undefined => loadedWorlds.get(biome)

/** A level's ride: the registry's (level 1's), else its world's once that chunk has arrived (#960); undefined before. */
export function levelRide(id: string): LevelRide | undefined {
  const config = getLevelConfig(id)
  return config && (config.ride ?? loadedWorld(config.biome)?.rides?.[id])
}

/** A biome's ground, for every caller: an interior's authored `floor` as given, else the noise terrain kept off the track. */
export function groundOf(biome: BiomeType, def: BiomeDefinition, trackSamples?: TrackSample[]): HeightFunction {
  return def.floor ?? createHeightFunction(biome, trackSamples)
}

/** The running level's world, provided by `LevelScene` once its chunk has loaded. */
export const WorldContext = createContext<World | null>(null)

export function useWorld(): World {
  const world = useContext(WorldContext)
  if (!world) throw new Error('useWorld: no world (mount inside LevelScene)')
  return world
}
