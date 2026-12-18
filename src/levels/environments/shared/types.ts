import type { TrackParams } from '@/types/level'
import type { ComponentType } from 'react'
import type * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'
import type { DarkSectionSpec, LevelMechanics, MaelstromSpec, RogueWaveSpec, SeaArchSpec, WhaleBreachSpec } from '@/types/level'
import type { Rng } from '@/utils/rng'
import type { AtmosphereConfig } from '../atmosphere'
import type { FogModifiers } from './sceneFog'
import type { SpotClearer, KeepOff, PlacementBounds } from '@/entities/spawning/spawnPlacement'
import type { CrashPad } from '@/entities/spawning/padFlight.hot'
import type { BridgeSpec } from '@/entities/spawning/bridgeSpec'
import type { SlipSpec } from '@/entities/spawning/slipSpec'
import type { planWake } from '@/entities/spawning/sandWake'
import type { SurfSpec } from '@/entities/spawning/surfSpec'
import type { Squad } from '@/entities/spawning/surveillance'
import type { PerchSpec } from '@/entities/spawning/perch'
import type { RoostSpec } from '@/entities/enemies/batRoost'
import type { SpillSource } from '@/entities/spawning/spill'
import type { BreakOutSlot } from '@/entities/spawning/breakOut'
import type { HeroShot } from '@/track/introCamera.hot'
import type { WaterlineLeg } from '@/track/supportTowers'

/** One stop of a terrain colour ramp. */
export interface ColorStop {
  height: number // normalized height 0-1
  color: THREE.Color
}

/** Terrain vertex colours: height ramp + colour blended in on steep slopes. */
export interface ColorRamp {
  stops: ColorStop[]
  cliffColor: THREE.Color
}

/** One instanced tree species (trunk + canopy). */
export interface TreeTypeConfig {
  trunkColor: string
  canopyColors: (rng: Rng) => string
  canopyGeoFactory: () => THREE.BufferGeometry
  heightRange: [number, number]
}

/** How a biome scatters trees over its terrain (see shared/TreeField.tsx). */
export interface BiomeTreeConfig {
  types: TreeTypeConfig[]
  /** Cap on the level's requested `treeCount` (undefined = no cap). */
  maxCount?: number
  /** Annulus the trees are scattered in. */
  minRadius: number
  maxRadius: number
  /** Slope rejection angle in radians (PI/6 for mountains, PI/4 for flat biomes). */
  maxSlope: number
  /** Fraction of a tree's own colour added as unlit light, for biomes whose backlit trees go black next to bright ground (arctic). */
  fill?: number
}

/** Props every biome's decorations component receives. */
export interface BiomeDecorationsProps {
  heightFn: HeightFunction
  /** Terrain as drawn (`createTerrainSurface`): stand grounded props on this. */
  groundFn: HeightFunction
  /** The level's only track input: use with `shared/trackClearance.ts` and `shared/trackScatter.ts`. */
  track: ArcTable
  atmosphere: AtmosphereConfig
}

/** Props every biome's features component (landmarks, terrain features, events) receives. */
export interface BiomeFeaturesProps {
  heightFn: HeightFunction
  groundFn: HeightFunction
  track: ArcTable
  /** The ride's speeds (`rideModel`), for biome events timed on the ride (Ocean's whale). */
  speeds: RideSpeeds
  /** The level's whale breach (`environment.whale`), when it asks for one (Ocean's Features). */
  whale?: WhaleBreachSpec
  /** The level's Maelstrom (`environment.maelstrom`), when it has one (Ocean's Features). */
  maelstrom?: MaelstromSpec
  /** The level's Rogue Wave (`environment.rogueWave`), when it asks for one (Ocean's Features). */
  rogueWave?: RogueWaveSpec
  /** Level 10's Ghost Shift (#1411, `environment.ghostShift`): the cavern's dead lanterns and machines start as the car enters it, not in Boss Rush (Mine's Features). */
  ghostShift?: boolean
  /** The level's sea arch over the rails (`environment.seaArch`), when it has one (Ocean's Features). */
  seaArch?: SeaArchSpec
  /** Level 8's Overgrowth (#1415, `LevelConfig.overgrowth`): creepers across the rails (Jungle's Features). */
  overgrowth?: boolean
  /** Level 9's Slip the Moorings (#1399, `environment.moorings`): the airship's shackles and cargo, not in Boss Rush (Sky's Features). */
  moorings?: boolean
  /** Level 8's Shut the falls (#1416, `LevelConfig.sluice`): the sluice gate on the falls' lip and the shrine behind them, on the day ride only (Jungle Ruins' Features). */
  sluice?: boolean
  /** When the level's clouds part (`environment.cloudParting`), when it asks for it (Sky's Features). */
  cloudParting?: TrackParams
  /** The track's breakable spans (`breakableSpans`, #1498): the sky's Features leaves the islands the Kite Fortress carries off to it (#1531). */
  breakableSpans?: readonly { from: number; to: number }[]
  /** Level 8's rope bridge (#1417), mounted when a wave rides it, never in Boss Rush (Jungle Ruins' Features): the track fraction its cut closes at, the jump's booster. */
  ropeBridge?: number
  /** The track's dark sections (#752), for a biome that builds round one (Arctic's ice cave). */
  darkSections?: readonly DarkSectionSpec[]
  atmosphere: AtmosphereConfig
  /** The scene fog's modifiers, for biome events that pull it in (the volcanic eruption publishes `fog.eruption`). */
  fog: FogModifiers
}

/** Ground that gives off its own light (volcanic: beside the lava), baked per terrain vertex. */
export interface TerrainGlow {
  color: THREE.ColorRepresentation
  intensity: number
  /** 0..1 at world (x, z), sampled once per terrain vertex. */
  sample: (x: number, z: number) => number
}

/** One kind of particle in a field (ash, embers, snowflakes, dust…). */
export interface ParticleLayer {
  /** sRGB hex. */
  color: number
  opacity: number
  /** Diameter in world units; on screen it is clamped to [1, maxPixels]. */
  size: number
  maxPixels: number
  /** Drift in world units per second (each point varies it ±30%). */
  velocity: [number, number, number]
  sway: number
  /** 0 = steady, 1 = strong flicker. */
  flicker: number
  /** Adds light (embers, plankton) instead of covering what is behind it (ash, dust). */
  additive: boolean
}

/** A burst of extra secondary-layer points that fade in when a bus event fires (volcanic eruption embers). */
export interface ParticleBoost {
  event: string
  /** Extra points, hidden until the event: they fade in and out, so no point ever changes layer. */
  count: number
  /** Seconds: linear fade in, at full strength, linear fade out (no point pops in or out). */
  riseS: number
  holdS: number
  fadeS: number
}

/** A boost's rise / hold / fade alone: what `boostStrength` and `stepBoost` read (the weather pulse's too, `weatherPulse.ts`). */
export type BoostEnvelope = Pick<ParticleBoost, 'riseS' | 'holdS' | 'fadeS'>

/** What `BiomeEnvironment` hands a biome's `Water`. */
export interface BiomeWaterProps {
  atmosphere: AtmosphereConfig
  groundFn: HeightFunction
  terrainSize: number
}

/** Ambient particles wrapping in a box around the camera (`shared/ParticleField.tsx`, presets in `shared/particlePresets.ts`). */
export interface ParticleFieldPreset {
  count: number
  /** Box around the camera the points wrap inside, world units. */
  box: [number, number, number]
  primary: ParticleLayer
  secondary: ParticleLayer
  /** Share of `count` drawn as the secondary layer. */
  secondaryShare: number
  boost?: ParticleBoost
}

export interface TowerHaze {
  y: number
  fade: number
}

/**
 * Everything BiomeEnvironment needs to render a biome. Sky/light/fog/grade
 * stay in `atmosphere.ts`; terrain noise stays in `utils/terrainNoise.ts`.
 * Rendered in order: terrain, (water), trees, Decorations, Features, particles.
 */
export interface BiomeDefinition {
  colorRamp: ColorRamp
  terrainGlow?: TerrainGlow
  /** null = this biome never has trees. */
  trees: BiomeTreeConfig | null
  /**
   * Terrain material (must use vertex colours), for the run's atmosphere (a Night Ride's, `nightPreset.ts`); default: flat-shaded
   * vertex-coloured Phong with `terrainGlow` applied. A custom material ignores `terrainGlow`.
   */
  createTerrainMaterial?: (atmosphere: AtmosphereConfig) => THREE.Material
  /** Scattered InstancedMesh props (cacti, coral, crystals…). */
  Decorations?: ComponentType<BiomeDecorationsProps>
  /** Landmarks, terrain-conforming features and biome events. */
  Features?: ComponentType<BiomeFeaturesProps>
  /**
   * The sea a level with `environment.hasWater` draws (Ocean's `OceanWater`): the world's own, so the biomes without
   * one never download it (#1670).
   */
  Water?: ComponentType<BiomeWaterProps>
  /** Foam where the track's tower legs stand in that sea at y = 0 (Ocean's `TowerFoam`, #1748); `TrackTowers` mounts it with the legs' `towerWaterline`. */
  TowerFoam?: ComponentType<{ legs: readonly WaterlineLeg[] }>
  /** Ambient air particles around the camera (one draw call). */
  particles?: ParticleFieldPreset
  /** An authored floor in place of the noise terrain (an interior: the gym's hall and its pit; its terrain config is `authoredFloor`); no track suppression. Read through `groundOf` (`worlds.ts`). */
  floor?: HeightFunction
  /**
   * The `floor` is the ground as drawn, where the terrain mesh isn't (Sky Harbour: Harbour Island's turf, the cloud sea round it,
   * #1172): what stands on the ground (the towers' feet) reads `floor` itself in place of the mesh's surface (`createTerrainSurface`).
   */
  floorAsDrawn?: boolean
  /** A floor that is haze, not ground (Sky Harbour's cloud sea, which parts mid-run, #1555): tower legs fade out over `fade` above `y` (`withLegFade`), and a foot at or under `y` gets no pad. */
  towerHaze?: TowerHaze
  /** What the enemies stand and spawn on where it isn't the terrain (the gym's mats over its floor, #1751); the boss and the props keep the ground. */
  surface?: HeightFunction
  /** An interior's walls and roof, inset: enemies are placed inside them, never behind a wall. */
  bounds?: PlacementBounds
  /** Landmarks and big props a ground enemy stood away from the track keeps out of (`spawnPlacement.ts` `whereTheApproachLooks`), and a swimmer's circle (`swimOrbit.ts`). */
  keepOff?: (groundFn: HeightFunction, track: ArcTable) => readonly KeepOff[]
  /**
   * What the enemies and the boss stand on over `ground` when the level's `mechanics` opt in to the biome's twist
   * (Antarctica's sea among the floes once its shelf breaks, `mechanics.shelfBreak`, #1384; the Inferno's lava once it
   * overflows, `mechanics.overflow`, #1386); undefined when it doesn't, and they stand on `ground`. The function it
   * returns is read every frame and on level time (`useGameStore.ts`), so it must not allocate. `LevelScene` passes
   * the mechanics the run mounts (Boss Rush has no Overflow); the terrain, the track and the props keep `ground`.
   */
  standOn?: (ground: HeightFunction, mechanics: LevelMechanics) => HeightFunction | undefined
  /** Moves an air enemy's placed spot out of the world's buildings (the city's towers, #323): scatter and formation alike, a formation's to where its approach sees it best (#871). */
  clearAir?: (groundFn: HeightFunction, track: ArcTable) => SpotClearer
  /** Moves a ground enemy's trackside spot onto open ground (the city's pavements, #963): `spawnPlacement.ts` `placeTracksideWave`. */
  clearGround?: (groundFn: HeightFunction, track: ArcTable) => SpotClearer
  /** The raised top a `perch` wave hangs over (`spawning/perch.ts`): the gym's Flame. */
  perch?: PerchSpec
  /** The crash pad seats a wave's `pads` members sit on, and their flights off them (#1394, `spawning/padFlight.hot.ts`): the gym's. */
  pads?: readonly CrashPad[]
  /** The timber sets a `roost` wave hangs under (`entities/enemies/batRoost.ts`): the mine's drift. */
  roost?: RoostSpec
  /** Where a `spill` wave flies out from at a ride distance (`spawning/spill.ts`): the Theme Park's runaway wheel (#1372). */
  spill?: (groundFn: HeightFunction, track: ArcTable, speeds: RideSpeeds) => SpillSource
  /** The slots a `breakOut` wave leaps from (`spawning/breakOut.ts`): level 4's snowmen frozen in the ice cave's walls (#1382). */
  breakOut?: (groundFn: HeightFunction, track: ArcTable, darkSections: readonly DarkSectionSpec[]) => readonly BreakOutSlot[]
  /** The rope bridge a `bridge` wave stands on (`spawning/bridgeSpec.ts`): the jungle's, #1417. */
  bridge?: BridgeSpec
  /** The dune a `slip` wave's pack stands on (`spawning/slipSpec.ts`): the desert's, #1364. */
  slip?: SlipSpec
  /** Plans an under-sand scorpion's furrow to its slot (`spawning/sandWake.ts`): the desert's, #1361, so its rules ship in that world's chunk. */
  wake?: typeof planWake
  /** The Rogue Wave a `surf` wave rides (`spawning/surfSpec.ts`): the ocean's, #1375. */
  surf?: SurfSpec
  /** Deals a `spotter` wave's squad (`spawning/surveillance.ts` `createSquad`): the city's, #1404. */
  squad?: (rng: () => number) => Squad
  /** The hero landmark the intro's tour passes (#675) and the results orbit circles (#328). */
  hero: HeroShot
}
