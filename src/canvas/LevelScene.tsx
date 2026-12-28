import { use, useCallback, useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { rushStages } from '@/levels/bossRush'
import { tourStages } from '@/levels/grandTour'
import type { LevelConfig, LevelRide } from '@/types/level'
import ChampionFight from './ChampionFight'
import NightSights from './NightSights'
import { rareSightOut, runSight } from '@/levels/environments/shared/nightSight'
import { mountedConfigs, runMechanics } from '@/levels/levelMechanics'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import TrackMesh from '@/track/TrackMesh'
import { getTrackDimensions } from '@/track/trackDimensions'
import { e2eRide, isE2E } from '@/testing/e2eState'
import { buildArcTable } from '@/track/arcLength'
import { withCoil, withDarkSections, withDragUnder, withTunnels } from '@/track/setPieces'
import CoasterCamera from '@/track/CoasterCamera'
import PhotoCamera from '@/track/PhotoCamera'
import { rideModel } from '@/track/ridePhysics'
import BiomeEnvironment from '@/levels/environments/BiomeEnvironment'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { TrackTableContext } from '@/track/TrackTableContext'
import { forgetWorldFailures, groundOf, levelRide, loadedWorld, loadWorld, WorldContext, type World } from '@/levels/environments/worlds'
import { levelTrees, tourObstacles } from '@/levels/environments/shared/treePlacement'
import ContactShadows from '@/levels/environments/shared/ContactShadows'
import {
  sampleTrackPath,
} from '@/utils/terrainNoise'
import { drawnTerrain, type DrawnTerrain } from '@/utils/thinTerrain'
import BulletPool from '@/combat/projectiles/BulletPool'
import Pickups from '@/combat/pickups/Pickups'
import ShotLinks from '@/combat/projectiles/ShotLinks'
import ParticleExplosionPool from '@/effects/ParticleExplosion'
import EnemySpawner from '@/entities/spawning/EnemySpawner'
import type { BossHitEvent } from '@/entities/bosses/BossBase'
import { projectedPx } from '@/entities/enemies/enemyReadability'
import { hitPopupPlace } from '@/effects/hitPopupPlace'
import type { PlacedSlip } from '@/entities/spawning/slipSpec'
import { breakableSpans, hardRouteFor, hardRouteOf, towOf, withBackwards } from '@/track/mechanics'
import { sampleTrackXZ, setTrackOutline } from '@/track/trackOutline'
import { eventBus } from '@/core/EventBus'
import { BYSTANDER_HIT_EVENT, bystanderWarning, type BystanderHitEvent } from '@/combat/bystanders'
import { BELAY_SAVED_EVENT, BELAY_WHIPPER_EVENT, SAVED_WORD, WHIPPER_WORD, type BelayEvent } from '@/combat/belayEvent'
import { BONUS_SCORED_EVENT, type EnemyKilledEvent } from '@/combat/hitFeedback'
import { STATUE_SHATTERED_EVENT, type StatueShatteredEvent } from '@/combat/flashFreeze'
import SecondGun from '@/combat/secondGun'
import ShootingController from './ShootingController'
import GameTimer from './GameTimer'
import ShaderWarmup from './ShaderWarmup'
import RidePhoto from './RidePhoto'
import KillCam from './KillCam'
import { RUN_SECONDS } from '@/levels/pacing'
import { photoDistance } from '@/track/photoMarker'
import LevelAudio from './LevelAudio'
import { levelWeather } from '@/levels/environments/shared/weatherPulse'
import { useGameStore } from '@/store/useGameStore'
import { mirrorX } from '@/combat/mirror'
import type { EnemyWave } from '@/types/level'

/** A Boss Rush stage (#1011) is its boss alone: no waves, no golden balloons. */
const NO_WAVES: EnemyWave[] = []

/** Projects 'enemy:killed', bystander-hit, belay duty's (#1391), statue-shattered, no-kill bonus (`BONUS_SCORED_EVENT`) and boss hit (#2252) 3D events to screen coords for HTML score popups */
function KillProjector() {
  const { camera, size } = useThree()
  const vec = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    const emitAt = (
      position: { x: number; y: number; z: number },
      popup: { multiplier: number; score: number; label?: string; big?: 'boss' | 'prize'; trick?: number; call?: string },
    ) => {
      vec.set(position.x, position.y, position.z).project(camera)
      const screenX = ((mirrorX() * vec.x + 1) / 2) * size.width
      const screenY = ((-vec.y + 1) / 2) * size.height
      eventBus.emit('score-popup:screen', { screenX, screenY, ...popup })
    }
    // The words set pieces send are what the world medals read (#2463).
    const onWord = (word: unknown) => useGameStore.getState().addFeat(word as string)
    const onKilled = (data: unknown) => {
      const d = data as EnemyKilledEvent
      if (d.label && !d.trick) onWord(d.label)
      // A first ride's trick (#2966) pays without its call.
      const words = !d.trick ? { label: d.label } : useGameStore.getState().firstRide ? {} : { trick: d.trick, call: d.label }
      emitAt(d.position, { multiplier: d.multiplier, score: d.score, big: d.big && (d.bossPart ? 'boss' : 'prize'), ...words })
    }
    const onBystander = (data: unknown) => {
      const d = data as BystanderHitEvent
      emitAt(d.position, { multiplier: 1, score: -d.penalty, label: bystanderWarning(d.type) })
    }
    const onSaved = (data: unknown) => {
      const d = data as BelayEvent
      emitAt(d.position, { multiplier: useGameStore.getState().combo.multiplier, score: d.points, label: SAVED_WORD })
    }
    const onWhipper = (data: unknown) => emitAt((data as BelayEvent).position, { multiplier: 1, score: 0, label: WHIPPER_WORD })
    const onShattered = (data: unknown) => {
      const d = data as StatueShatteredEvent
      emitAt(d.position, { multiplier: d.multiplier, score: d.score, call: 'Shatter!' })
    }
    const onBossHit = (data: unknown) => {
      const { score, multiplier, position, radius } = data as BossHitEvent
      if (score <= 0) return
      const distance = camera.position.distanceTo(position)
      vec.copy(position).project(camera)
      if (vec.z > 1) return
      const r = projectedPx(radius, distance, size.height, (camera as THREE.PerspectiveCamera).fov)
      const at = hitPopupPlace(((mirrorX() * vec.x + 1) / 2) * size.width, ((1 - vec.y) / 2) * size.height, r, size.width)
      eventBus.emit('score-popup:screen', { screenX: at.x, screenY: at.y, multiplier, score, hit: true })
    }
    eventBus.on('boss:hit', onBossHit)
    eventBus.on('enemy:killed', onKilled)
    eventBus.on('wave:announce', onWord)
    eventBus.on(BYSTANDER_HIT_EVENT, onBystander)
    eventBus.on(BELAY_SAVED_EVENT, onSaved)
    eventBus.on(BELAY_WHIPPER_EVENT, onWhipper)
    eventBus.on(STATUE_SHATTERED_EVENT, onShattered)
    eventBus.on(BONUS_SCORED_EVENT, onKilled)
    return () => {
      eventBus.off('boss:hit', onBossHit)
      eventBus.off('enemy:killed', onKilled)
      eventBus.off('wave:announce', onWord)
      eventBus.off(BYSTANDER_HIT_EVENT, onBystander)
      eventBus.off(BELAY_SAVED_EVENT, onSaved)
      eventBus.off(BELAY_WHIPPER_EVENT, onWhipper)
      eventBus.off(STATUE_SHATTERED_EVENT, onShattered)
      eventBus.off(BONUS_SCORED_EVENT, onKilled)
    }
  }, [camera, size, vec])

  return null
}

function hexToRgb(hex: number): [number, number, number] {
  return [
    ((hex >> 16) & 0xff) / 255,
    ((hex >> 8) & 0xff) / 255,
    (hex & 0xff) / 255,
  ]
}

/** The level's world chunk (#862), for the loading screen to fetch as soon as this chunk is in; a failed one is forgotten by `SceneManager`'s boundary. */
export { forgetWorldFailures, loadWorld }
/** The crosshair's windsock tick (#1398) rides in the level core, which carries the wind, so the title's startup JS has none of it. */
export { default as SecondCrosshair } from '@/combat/SecondCrosshair'
export { default as WindsockTick } from '@/combat/WindsockTick'
export { buildSharedPrograms } from './sharedPrograms'
/** The campaign's ending (#2464) rides here too: it uses the core's night sky and the theme park world's fireworks. */
export { loadEndingNight } from './EndingNight'

/**
 * A level's whole scene, in its own lazy chunk (#376) so the title's startup JS carries no level code; it suspends
 * until its world's chunk (#862: the biome, its enemies and boss, the level's ride, #960) has arrived too. Only this wrapper suspends: the
 * scene's hooks live in `LevelWorld`, which renders with its world in hand.
 */
export default function LevelScene({ levelId }: { levelId: string }) {
  const config = getLevelConfig(levelId)
  if (!config) return null
  const world = loadedWorld(config.biome) ?? use(loadWorld(config.biome))
  const ride = levelRide(levelId)
  if (!ride) throw new Error(`${levelId}: no ride in the registry or its world's chunk (LevelConfig.ride, World.rides)`)
  return <LevelWorld levelId={levelId} config={config} ride={ride} world={world} />
}

function LevelWorld({ levelId, config, ride, world }: { levelId: string; config: LevelConfig; ride: LevelRide; world: World }) {
  const { environment, biome, enemies, combat, boss, pickups, goldenBalloons } = config
  const { track, walls, goldenTarget } = ride
  const def = world.biome
  const runMode = useGameStore((s) => s.runMode)
  const together = runMode.mode === 'together'
  const bossOnly = runMode.mode === 'bossRush'
  const runId = useGameStore((s) => s.runId)
  // The Night Rides keep their own look; the hidden golden target (#1304), Ring the Bell (#1368) and Shut the falls (#1416)
  // are the day ride's (a mechanic says so itself, `LevelMechanic.dayOnly`).
  const night = useGameStore((s) => s.runVariant === 'night')
  const rareOut = useGameStore((s) => rareSightOut(s.runMode.mode, s.runSeed, levelId in s.savedScores))
  const { sight, out } = runSight(world, runMode.mode, night, rareOut)
  // A Grand Tour stage (#1299) keeps its waves; only the last world's boss comes out.
  const tourStage = runMode.mode === 'grandTour' ? tourStages(getAllLevels())[runMode.stage] : undefined
  const stageBoss = tourStage && !tourStage.boss ? undefined : boss
  const tow = towOf(track.mechanics)
  // With no boss to carry the car over the tow, the world's carrier does (#1501).
  const TowCarrier = tow && !stageBoss ? world.towCarrier : undefined
  // The next Boss Rush or Grand Tour stage's world chunk loads while this stage plays (#1204), so `endRun` moves on with no stall.
  useEffect(() => {
    const next =
      runMode.mode === 'bossRush'
        ? rushStages(getAllLevels())[runMode.stage + 1]
        : runMode.mode === 'grandTour'
          ? tourStages(getAllLevels())[runMode.stage + 1]
          : undefined
    const nextBiome = next && getLevelConfig(next.levelId)?.biome
    if (nextBiome) loadWorld(nextBiome).catch(() => {})
  }, [runMode])
  useEffect(() => {
    if (!isE2E) return
    e2eRide.beats = track.rideV2?.beats ?? []
    return () => {
      e2eRide.beats = []
    }
  }, [track])

  const curve = useMemo(() => createTrackCurve(track), [track])

  const trackDims = useMemo(() => getTrackDimensions(track), [track])
  const spans = useMemo(() => breakableSpans(track.mechanics), [track])
  const trackTable = useMemo(
    () =>
      withCoil(
        withDragUnder(
          withBackwards(withDarkSections(withTunnels(buildArcTable(curve), track.tunnels, trackDims.trackScale), track.darkSections), track.mechanics),
          track.dragUnder,
        ),
        track.coil,
      ),
    [curve, track.tunnels, track.darkSections, track.mechanics, track.dragUnder, track.coil, trackDims],
  )
  const pointAt = useMemo(() => (t: number) => curve.getPointAt(t), [curve])
  const trackSamples = useMemo(() => sampleTrackPath((t) => curve.getPointAt(t)), [curve])
  const heightFn = useMemo(() => groundOf(biome, def, trackSamples), [biome, def, trackSamples])
  const { surface: groundFn, index: groundIndex } = useMemo<DrawnTerrain>(
    () => (def.floorAsDrawn ? { surface: heightFn } : drawnTerrain(biome, heightFn, trackSamples)),
    [heightFn, biome, def, trackSamples],
  )

  const mechanics = useMemo(
    () => runMechanics(levelId, config.mechanics, world.mechanics, { bossOnly, night }),
    [levelId, config, world, bossOnly, night],
  )
  // Antarctica's floes (#1384) and the Inferno's Overflow (#1386): the enemies and the boss rise with the floes or the lava
  // once the twist comes (`BiomeDefinition.standOn` reads the mechanics this run mounts: no Overflow in Boss Rush).
  const runConfigs = useMemo(() => mountedConfigs(mechanics), [mechanics])
  const standOn = useMemo(() => {
    const ground = def.surface ?? heightFn
    return def.standOn?.(ground, runConfigs) ?? ground
  }, [runConfigs, def, heightFn])
  const bossGround = useMemo(() => def.standOn?.(groundFn, runConfigs) ?? groundFn, [runConfigs, def, groundFn])
  const trees = useMemo(
    () => levelTrees(biome, def, environment.treeCount, heightFn, groundIndex ? groundFn : heightFn, trackTable),
    [def, environment.treeCount, heightFn, groundFn, groundIndex, trackTable, biome],
  )
  const obstacles = useCallback(() => tourObstacles(def, groundFn, trackTable, trees), [def, groundFn, trackTable, trees])
  const weather = useMemo(() => levelWeather(enemies), [enemies])
  const keepOff = useMemo(() => def.keepOff?.(groundFn, trackTable), [def, groundFn, trackTable])
  const breakOut = useMemo(() => def.breakOut?.(groundFn, trackTable, track.darkSections ?? []), [def, groundFn, trackTable, track])
  const clearAir = useMemo(() => def.clearAir?.(groundFn, trackTable), [def, groundFn, trackTable])
  const clearGround = useMemo(() => def.clearGround?.(groundFn, trackTable), [def, groundFn, trackTable])
  const speeds = useMemo(() => rideModel(track, trackTable), [track, trackTable])
  const spill = useMemo(() => def.spill?.(groundFn, trackTable, speeds), [def, groundFn, trackTable, speeds])
  const photoAt = useMemo(() => photoDistance(trackTable, track.photo, speeds, RUN_SECONDS), [trackTable, track.photo, speeds])
  // Level 2's dune slip (#1364): the dune its `slip` wave crosses the foot of, placed from the rider at the wave's start.
  const slip = useMemo((): PlacedSlip | undefined => {
    const site = bossOnly ? undefined : def.slip?.site(trackTable, speeds, enemies, groundFn)
    return site && def.slip && { spec: def.slip, site }
  }, [bossOnly, enemies, def, trackTable, speeds, groundFn])
  const hardRoute = useMemo(() => hardRouteFor(curve, track.mechanics), [curve, track.mechanics])
  useEffect(() => {
    const hard = track.mechanics && hardRouteOf(curve, track.mechanics)
    setTrackOutline(levelId, hard ? [sampleTrackXZ(curve), sampleTrackXZ(hard)] : [sampleTrackXZ(curve)])
  }, [levelId, curve, track.mechanics])
  const color1 = useMemo(() => hexToRgb(track.color1), [track.color1])
  const color2 = useMemo(() => hexToRgb(track.color2), [track.color2])

  return (
    <WorldContext.Provider value={world}>
      <TerrainContext.Provider value={heightFn}>
        <TrackTableContext.Provider value={trackTable}>
        <CoasterCamera
          curve={curve}
          table={trackTable}
          trackScale={trackDims.trackScale}
          speeds={speeds}
          mechanics={track.mechanics}
          heightOffset={trackDims.eyeHeight}
          hero={def.hero}
          groundFn={groundFn}
          bounds={def.bounds}
          obstacles={obstacles}
        />
        <PhotoCamera groundFn={groundFn} bounds={def.bounds} eyeHeight={trackDims.eyeHeight} />
        <ContactShadows groundFn={groundFn}>
          <TrackMesh
            curve={curve}
            color1={color1}
            color2={color2}
            glow={track.glow}
            segments={track.segments}
            dims={trackDims}
            groundFn={groundFn}
            table={trackTable}
            mechanics={track.mechanics}
          />
          <BiomeEnvironment
            biome={biome}
            groundFn={groundFn}
            groundIndex={groundIndex}
            track={trackTable}
            speeds={speeds}
            darkSections={track.darkSections}
            weather={weather ?? undefined}
            breakableSpans={spans}
            mechanics={mechanics}
            waves={enemies}
            trackParams={track}
            hasWater={environment.hasWater}
            trees={trees}
          />
        </ContactShadows>
        <BulletPool key={together ? 2 : 1} guns={together ? 2 : 1} bulletColor={combat?.bulletColor} bulletSize={combat?.bulletSize} miss={world.miss} groundFn={world.miss.ground ?? groundFn} />
        <ParticleExplosionPool />
        <ShotLinks />
        <Pickups levelId={levelId} ids={pickups} gun={world.gun?.id} pointAt={pointAt} trackScale={trackDims.trackScale} />
        {/* Before EnemySpawner: its mount effect announces the first wave, and the
            stinger listener must already be subscribed. */}
        <LevelAudio />
        <TerrainContext.Provider value={standOn}>
          <EnemySpawner
            waves={bossOnly ? NO_WAVES : enemies}
            goldenBalloonCount={bossOnly ? 0 : goldenBalloons}
            goldenTarget={bossOnly || night ? undefined : goldenTarget}
            trackTable={trackTable}
            groundFn={groundFn}
            bossGround={bossGround}
            boss={stageBoss}
            rideSpeeds={speeds}
            trackScale={trackDims.trackScale}
            walls={walls}
            bounds={def.bounds}
            keepOff={keepOff}
            clearAir={clearAir}
            clearGround={clearGround}
            hardRoute={hardRoute}
            tow={tow}
            darkSections={track.darkSections}
            perch={def.perch}
            pads={def.pads}
            roost={def.roost}
            spill={spill}
            breakOut={breakOut}
            bridge={def.bridge}
            slip={slip}
            surf={def.surf}
            squad={def.squad}
            planWake={def.wake}
          />
        </TerrainContext.Provider>
        {config.champion && world.champion && !bossOnly && (
          <ChampionFight key={runId} champion={world.champion} track={trackTable} speeds={speeds} trackParams={track} heightFn={heightFn} />
        )}
        {sight && <NightSights sight={sight} out={out} track={trackTable} speeds={speeds} />}
        {TowCarrier && tow && <TowCarrier tow={tow} track={trackTable} />}
        <ShootingController />
        {together && <SecondGun />}
        <GameTimer />
        <KillProjector />
        <RidePhoto table={trackTable} at={photoAt} />
        <KillCam />
        <ShaderWarmup levelId={levelId} />
        </TrackTableContext.Provider>
      </TerrainContext.Provider>
    </WorldContext.Provider>
  )
}
