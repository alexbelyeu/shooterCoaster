import type { TrackParams } from '@/types/level'
import { useMemo, useRef, useEffect, useContext, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { atmosphereFor } from './nightPreset'
import type { BiomeType, DarkSectionSpec, EnemyWave } from '@/types/level'
import { mountedConfigs, type RunMechanic } from '@/levels/levelMechanics'
import type { ArcTable } from '@/track/arcLength'
import type { RideSpeeds } from '@/track/ridePhysics'
import {
  getTerrainMeshSize,
  TERRAIN_MESH_SEGMENTS,
  type HeightFunction,
} from '@/utils/terrainNoise'
import { useGameStore } from '@/store/useGameStore'
import { setRimLift } from '@/entities/enemies/enemyRim'
import { TerrainContext } from './TerrainContext'
import { useWorld } from './worlds'
import Atmosphere from './shared/Atmosphere'
import TreeField from './shared/TreeField'
import type { PlacedTree } from './shared/treePlacement'
import ParticleField from './shared/ParticleField'
import Scenery from './shared/Scenery'
import Weather from './shared/Weather'
import type { LevelWeather } from './shared/weatherPulse'
import { aerialDamp, combineFog, createFogModifiers, resetFogModifiers } from './shared/sceneFog'
import { SKY_VEIL, SKY_VEIL_COLOR } from './SkyDome'
import { DUSK } from './shared/dusk'
import { stepChainLight } from './shared/chainLight.hot'
import { AERIAL_OFF, resolveAerialFog, setAerialFog } from './shared/aerialFog'
import { addTerrainGlow, createNoiseTerrain, createTerrainMaterial } from './shared/terrainMesh'

interface BiomeEnvironmentProps {
  biome: BiomeType
  /** Terrain as drawn (`drawnTerrain`), and its triangles where it is thinned. */
  groundFn: HeightFunction
  groundIndex?: Uint16Array
  track: ArcTable
  speeds: RideSpeeds
  /** The track's dark sections (#752), dimming the atmosphere while the rider is in one. */
  darkSections?: readonly DarkSectionSpec[]
  /** The weather its waves bring (#798): fog and driven streaks with the wave. */
  weather?: LevelWeather
  /** The track's breakable spans (Sky's Features). */
  breakableSpans?: readonly { from: number; to: number }[]
  /** The level's mechanics this run mounts (`runMechanics`, #1726), after the biome's Features. */
  mechanics: readonly RunMechanic[]
  /** The level's waves, for a mechanic timed or placed from one (`MechanicProps.waves`). */
  waves: readonly EnemyWave[]
  /** The level's ride, for a mechanic placed from its track mechanics (`MechanicProps.trackParams`). */
  trackParams: TrackParams
  hasWater?: boolean
  /** The level's placed trees (`levelTrees`). */
  trees: readonly PlacedTree[]
}

/**
 * Thin host for one biome: shared atmosphere + terrain + water + trees, then the
 * biome's own Decorations and Features from its world (`worlds.ts`,
 * `biomes/<biome>/`). Per-biome code never goes in this file.
 *
 * It owns the scene fog's near and far: a dark section, the volcanic eruption and the weather each publish a modifier
 * into `fogMods`, combined here once a frame (`combineFog`), and a new run starts them all from the biome's fog.
 * It steps the world's `chainLight` (#2619) too, and sets the aerial fog's tint (`shared/aerialFog.ts`), damped while those effects close the fog in.
 */
export default function BiomeEnvironment({
  biome,
  groundFn,
  groundIndex,
  track,
  speeds,
  darkSections,
  weather,
  breakableSpans,
  mechanics,
  trackParams,
  waves,
  hasWater = false,
  trees,
}: BiomeEnvironmentProps) {
  const atmosphere = atmosphereFor(biome, useGameStore((s) => s.runVariant))
  const mounted = useMemo(() => mountedConfigs(mechanics), [mechanics])
  const { biome: def, chainLight, scenery } = useWorld()
  const heightFn = useContext(TerrainContext)
  const fogRef = useRef<THREE.Fog>(null)
  const [fogMods] = useState(createFogModifiers)
  const [fogRange] = useState(() => ({ near: 0, far: 0, veiled: false }))
  const runId = useGameStore((s) => s.runId)

  useEffect(() => resetFogModifiers(fogMods), [runId, fogMods])
  useEffect(() => {
    setRimLift(atmosphere.enemyRimLift ?? 1, atmosphere.enemySheen, atmosphere.birdMoon)
    return () => setRimLift(1)
  }, [atmosphere])
  const aerial = useMemo(() => resolveAerialFog(atmosphere), [atmosphere])
  const duskAerial = useMemo(() => (atmosphere.dusk?.turnsFog ? resolveAerialFog(atmosphere.dusk) : aerial), [atmosphere, aerial])
  useEffect(() => () => setAerialFog(AERIAL_OFF), [])

  useEffect(
    () => () => {
      if (chainLight) chainLight.lit.value = 0
    },
    [chainLight],
  )

  useFrame((_, delta) => {
    if (chainLight) stepChainLight(chainLight, useGameStore.getState().combo.count, delta)
    const fog = fogRef.current
    if (!fog) return
    combineFog(atmosphere, fogMods, fogRange)
    fog.near = fogRange.near
    fog.far = fogRange.far
    // Once more after the veil lifts, to give the colour back: outside it `Atmosphere` and `DarkSections` own it
    const veiled = SKY_VEIL.value > 0
    if (veiled || fogRange.veiled) fog.color.setHex(atmosphere.sky.horizon).lerp(SKY_VEIL_COLOR.value, SKY_VEIL.value)
    fogRange.veiled = veiled
    setAerialFog(aerial, aerialDamp(fogMods), duskAerial, DUSK.value)
    const report = window.__SC_TEST__?.weather
    if (report) {
      report.fogNear = fog.near
      report.fogFar = fog.far
    }
  })

  const groundGeo = useMemo(() => {
    const geo = createNoiseTerrain(def.colorRamp, groundFn, getTerrainMeshSize(biome), TERRAIN_MESH_SEGMENTS, groundIndex)
    if (def.terrainGlow) addTerrainGlow(geo, def.terrainGlow)
    return geo
  }, [biome, def, groundFn, groundIndex])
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
      {Features && <Features heightFn={heightFn} groundFn={groundFn} track={track} speeds={speeds} breakableSpans={breakableSpans} darkSections={darkSections} atmosphere={atmosphere} mechanics={mounted} fog={fogMods} />}

      {/* The level's own mechanics, each from its world's mechanics/ folder. The config's type is each module's own. */}
      {mechanics.map(({ id, mechanic: { Component }, config }) => (
        <Component key={id} config={config as never} heightFn={heightFn} groundFn={groundFn} track={track} speeds={speeds} atmosphere={atmosphere} fog={fogMods} waves={waves} trees={trees} trackParams={trackParams} />
      ))}

      {scenery && <Scenery {...scenery} />}

      {/* Ambient air particles around the camera */}
      {particles && <ParticleField preset={particles} />}
      {weather && <Weather weather={weather} atmosphere={atmosphere} fog={fogMods} />}
    </>
  )
}
