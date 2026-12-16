import type { RideBeat, TrackParams } from '@/types/level'
import { useMemo, useRef, useEffect, useContext, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { atmosphereFor } from './nightPreset'
import type { BiomeType, DarkSectionSpec, LevelConfig, MaelstromSpec, RogueWaveSpec, SeaArchSpec, WhaleBreachSpec } from '@/types/level'
import type { SlipSite } from '@/entities/spawning/slipSpec'
import type { RunMechanic } from '@/levels/levelMechanics'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'
import {
  getTerrainMeshSize,
  TERRAIN_MESH_SEGMENTS,
  type HeightFunction,
} from '@/utils/terrainNoise'
import { hashString } from '@/utils/rng'
import { useGameStore } from '@/store/useGameStore'
import { setRimLift } from '@/entities/enemies/enemyRim'
import { TerrainContext } from './TerrainContext'
import { useWorld } from './worlds'
import Atmosphere from './shared/Atmosphere'
import TreeField from './shared/TreeField'
import { placeTrees } from './shared/treePlacement'
import ParticleField from './shared/ParticleField'
import Weather from './shared/Weather'
import type { LevelWeather } from './shared/weatherPulse'
import { aerialDamp, combineFog, createFogModifiers, resetFogModifiers } from './shared/sceneFog'
import { AERIAL_OFF, resolveAerialFog, setAerialFog } from './shared/aerialFog'
import { addTerrainGlow, createNoiseTerrain, createTerrainMaterial } from './shared/terrainMesh'

interface BiomeEnvironmentProps {
  biome: BiomeType
  /** Terrain as drawn (createTerrainSurface). */
  groundFn: HeightFunction
  track: ArcTable
  speeds: RideSpeeds
  /** The track's dark sections (#752), dimming the atmosphere while the rider is in one. */
  darkSections?: readonly DarkSectionSpec[]
  /** The weather its waves bring (#798): fog and driven streaks with the wave. */
  weather?: LevelWeather
  whale?: WhaleBreachSpec
  maelstrom?: MaelstromSpec
  rogueWave?: RogueWaveSpec
  /** The level second its haboob's storm starts (`environment.haboob`: its weather wave's start). */
  haboobAt?: number
  /** Where its dune slip stands (#1364: its `slip` wave's dune). */
  duneSlip?: SlipSite
  /** The level's Grid Down (`environment.gridDown`, City's Features). */
  gridDown?: boolean
  ghostShift?: boolean
  seaArch?: SeaArchSpec
  lavaBombs?: LevelConfig['lavaBombs']
  /** Level 1's Ring the Bell (#1368, `LevelRide.highStriker`), on the day ride only (Theme Park's Features). */
  highStriker?: boolean
  /** Level 8's Overgrowth (#1415, `LevelConfig.overgrowth`), out of Boss Rush (Jungle's Features). */
  overgrowth?: boolean
  /** Level 10's Echo (#1410, `EnemyWave.echo`): a level with a wave in the dark pings on every shot there (Mine's Features). */
  echo?: boolean
  /** Level 9's Slip the Moorings (#1399, `environment.moorings`), not in Boss Rush (Sky's Features). */
  moorings?: boolean
  /** Level 8's Shut the falls (#1416, `LevelConfig.sluice`), on the day ride only (Jungle Ruins' Features). */
  sluice?: boolean
  /** When the level's clouds part (`environment.cloudParting`, Sky's Features). */
  cloudParting?: TrackParams
  /** The track's breakable spans (Sky's Features). */
  breakableSpans?: readonly { from: number; to: number }[]
  /** Level 8's rope bridge (#1417), when a wave rides it (Jungle Ruins' Features): the track fraction its cut closes at. */
  ropeBridge?: number
  /** Level 5's plug (#1379, `LevelRide.volcanoPlug`, Volcanic's Features). */
  volcanoPlug?: boolean
  /** Level 10's Singing Geode (#1413, `LevelRide.singingGeode`, Mine's Features), not in Boss Rush: the ride's beats, which place its straight. */
  singingGeode?: readonly RideBeat[]
  /** Level 5's Overflow (#1386, `environment.overflow`, Volcanic's Features), not in Boss Rush. */
  overflow?: boolean
  /** The level's mechanics this run mounts (`runMechanics`, #1726), after the biome's Features. */
  mechanics: readonly RunMechanic[]
  hasWater?: boolean
  hasTrees?: boolean
  treeCount?: number
}

/**
 * Thin host for one biome: shared atmosphere + terrain + water + trees, then the
 * biome's own Decorations and Features from its world (`worlds.ts`,
 * `biomes/<biome>/`). Per-biome code never goes in this file.
 *
 * It owns the scene fog's near and far: a dark section, the volcanic eruption and the weather each publish a modifier
 * into `fogMods`, combined here once a frame (`combineFog`), and a new run starts them all from the biome's fog.
 * It also sets the aerial fog's tint (`shared/aerialFog.ts`), damped while those effects close the fog in.
 */
export default function BiomeEnvironment({
  biome,
  groundFn,
  track,
  speeds,
  darkSections,
  weather,
  whale,
  maelstrom,
  rogueWave,
  lavaBombs,
  haboobAt,
  duneSlip,
  gridDown,
  ghostShift,
  seaArch,
  highStriker,
  overgrowth,
  echo,
  moorings,
  sluice,
  cloudParting,
  breakableSpans,
  ropeBridge,
  volcanoPlug,
  singingGeode,
  overflow,
  mechanics,
  hasWater = false,
  hasTrees = false,
  treeCount = 0,
}: BiomeEnvironmentProps) {
  const atmosphere = atmosphereFor(biome, useGameStore((s) => s.runVariant))
  const def = useWorld().biome
  const heightFn = useContext(TerrainContext)
  const fogRef = useRef<THREE.Fog>(null)
  const trees = useMemo(
    () => (hasTrees && def.trees ? placeTrees(treeCount, def.trees, heightFn, track, hashString(`trees:${biome}`)) : []),
    [hasTrees, def.trees, treeCount, heightFn, track, biome],
  )
  const [fogMods] = useState(createFogModifiers)
  const [fogRange] = useState(() => ({ near: 0, far: 0 }))
  const runId = useGameStore((s) => s.runId)

  useEffect(() => resetFogModifiers(fogMods), [runId, fogMods])
  useEffect(() => {
    setRimLift(atmosphere.enemyRimLift ?? 1)
    return () => setRimLift(1)
  }, [atmosphere])
  const aerial = useMemo(() => resolveAerialFog(atmosphere), [atmosphere])
  useEffect(() => () => setAerialFog(AERIAL_OFF), [])

  useFrame(() => {
    const fog = fogRef.current
    if (!fog) return
    combineFog(atmosphere, fogMods, fogRange)
    fog.near = fogRange.near
    fog.far = fogRange.far
    setAerialFog(aerial, aerialDamp(fogMods))
    const report = window.__SC_TEST__?.weather
    if (report) {
      report.fogNear = fog.near
      report.fogFar = fog.far
    }
  })

  const groundGeo = useMemo(() => {
    const geo = createNoiseTerrain(def.colorRamp, heightFn, getTerrainMeshSize(biome), TERRAIN_MESH_SEGMENTS)
    if (def.terrainGlow) addTerrainGlow(geo, def.terrainGlow)
    return geo
  }, [biome, def, heightFn])
  const groundMat = useMemo(
    () => def.createTerrainMaterial?.(atmosphere) ?? createTerrainMaterial(def.terrainGlow),
    [def, atmosphere],
  )

  useEffect(() => {
    return () => groundGeo.dispose()
  }, [groundGeo])
  useEffect(() => {
    return () => groundMat.dispose()
  }, [groundMat])

  const { Decorations, Features, Water, particles } = def

  return (
    <>
      <Atmosphere atmosphere={atmosphere} fogRef={fogRef} darkSections={darkSections && { sections: darkSections, fog: fogMods }} />

      {/* Terrain mesh */}
      <mesh name="terrain" geometry={groundGeo} material={groundMat} />

      {/* Water (the world's sea, on a `hasWater` level) */}
      {hasWater && Water && <Water atmosphere={atmosphere} groundFn={groundFn} terrainSize={getTerrainMeshSize(biome)} />}

      {/* Trees */}
      {trees.length > 0 && def.trees && <TreeField trees={trees} config={def.trees} />}

      {/* Biome-specific InstancedMesh decorations */}
      {Decorations && <Decorations heightFn={heightFn} groundFn={groundFn} track={track} atmosphere={atmosphere} />}

      {/* Biome landmarks, terrain features and events */}
      {Features && <Features heightFn={heightFn} groundFn={groundFn} track={track} speeds={speeds} whale={whale} maelstrom={maelstrom} rogueWave={rogueWave} haboobAt={haboobAt} duneSlip={duneSlip} gridDown={gridDown} ghostShift={ghostShift} seaArch={seaArch} lavaBombs={lavaBombs} echo={echo} overgrowth={overgrowth} highStriker={highStriker} volcanoPlug={volcanoPlug} singingGeode={singingGeode} overflow={overflow} trees={trees} moorings={moorings} cloudParting={cloudParting} breakableSpans={breakableSpans} sluice={sluice} ropeBridge={ropeBridge} darkSections={darkSections} atmosphere={atmosphere} fog={fogMods} />}

      {/* The level's own mechanics, each from its world's mechanics/ folder. The config's type is each module's own. */}
      {mechanics.map(({ id, mechanic: { Component }, config }) => (
        <Component key={id} config={config as never} heightFn={heightFn} groundFn={groundFn} track={track} speeds={speeds} atmosphere={atmosphere} fog={fogMods} />
      ))}

      {/* Ambient air particles around the camera */}
      {particles && <ParticleField preset={particles} />}
      {weather && <Weather weather={weather} atmosphere={atmosphere} fog={fogMods} />}
    </>
  )
}
