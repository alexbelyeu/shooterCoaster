import { useMemo, useState, useCallback, useEffect, useRef, useContext } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { DarkSectionSpec, EnemyType, EnemyWave, GoldenTargetSpot, LevelConfig, WallSurface } from '@/types/level'
import type { ArcTable } from '@/track/arcLength'
import { indexAtT, tAtDistance } from '@/track/arcLength.hot'
import { rideProgress } from '@/track/rideProgress.hot'
import { type RideSpeeds } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { BOSS_KILL_HOLD_SECONDS, FOLLOWS_RIDER, LEAVES_UNSEEN, LEAVES_WITH_BOSS, nothingLeft, outOfReach, runReach, tooFarToFlyBack } from '@/levels/bossWin'
import { getCollisionTargets } from '@/combat/CollisionManager'
import { ENEMY_SILHOUETTE, maxReadableDistance } from '../enemies/enemyReadability'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import type { HeightFunction } from '@/utils/terrainNoise'
import { useWorld } from '@/levels/environments/worlds'
import GoldenBalloon from '../enemies/GoldenBalloon'
import GoldenTarget from '../enemies/GoldenTarget'
import { GOLDEN_TARGET_RADIUS, goldenTargetPosition } from '../enemies/goldenTarget'
import BossSpawner from '../bosses/BossSpawner'
import { BOSS_SPECS } from '../bosses/bossSpecs'
import { RIDE_ARRIVAL_LEAD_S } from '../bosses/bossModel'
import { GOLDEN_BALLOON, REPAIR, SCORE_VALUES, padCount, wakeCount } from '@/levels/scoring'
import { balloonColour } from '@/levels/barkerCall'
import { createRng, hashString, type Rng } from '@/utils/rng'
import { recordE2EEscape, recordE2ESpawns, recordE2ESquads, registerE2EWaves } from '@/testing/e2eState'
import type { Squad } from '@/entities/spawning/surveillance'
import { createFlock } from '@/entities/enemies/puffFlock'
import type { Shoal } from '@/entities/enemies/shoalFlee.hot'
import { requestSlowMo } from '@/combat/slowMo.hot'
import type { EnemyEntry } from '../enemies/EnemyBase'
import { ENEMY_RADII } from './enemyRadii'
import {
  clampToBounds, formationSlots, outsideNearField, placeFormationWave, placeTracksideWave, firstLanding, placeWallClimbers, placeWallSwarm, rideAheadOfWaves, rideToMerge,
  trackPoint, tracksideSlots,
  type EnemyOut, type FormationMotion, type FormationSlot, type SpotClearer, type KeepOff, type PlacementBounds, type RideAhead, type TracksideSlot,
} from './spawnPlacement'
import type { Vec3 } from '@/utils/vec3'
import { releasedEntry, type WaveRelease } from './waveRelease'
import {
  ENEMY_PLACEMENT, GOLDEN_BALLOON_SCATTER, WALL_STANDOFF, bystanderSlots, needWalls, readableScatterSpawn, swarmSlots, wallPoint, wallSlots, type SwarmSlot, type WallSlot,
} from './enemyPlacement'
import { waveCardSize } from './waveCard'
import { enemiesLeft, enemyCounts, newWaveProgress, nextWaveDue, onRoute, tickWaves } from './waveSchedule'
import type { HardRoute, TowMechanic } from '@/track/mechanics'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { narrowView, type NarrowView } from './narrowView'
import { ORBITS, placeOrbit, type SwimOrbit } from './swimOrbit'
import type { SandWake, planWake } from './sandWake'
import type { CrashPad } from './padFlight.hot'
import { CARRION_GROUND } from '../enemies/carrion.hot'
import { darkFloorSlots, placeOnDarkFloor, type EnemyFloor, type FloorSlot } from './darkFloor'
import { perchSlots, placeOnPerch, type PerchSlot, type PerchSpec } from './perch'
import type { PlacedSlip, SlipSlot } from './slipSpec'
import type { Roost } from '../enemies/batRoost'
import type { RoostSpec } from './roost'
import { lastShot } from '@/combat/hitFeedback'
import { placeSpill, spillSlots, SPILL_ENTRY_SECONDS, type SpillRing, type SpillSlot, type SpillSource } from './spill'
import type { BridgeSlot, BridgeSpec } from './bridgeSpec'
import type { SurfSpec } from './surfSpec'
import { TUBE_BALLOON_SCALE, placeInTube, tubeSlots, type TubeSlot } from '@/track/mirrorMaze'
import { ENEMY_JOIN, type EnemyJoinEvent, unjoinedIds } from './joinEnemy'
import { BREAK_OUT_SECONDS, placeBreakOut, type BreakOutSlot } from './breakOut'

interface EnemySpawnerProps {
  waves: EnemyWave[]
  goldenBalloonCount?: number
  /** The world's hidden golden target (#1304); none when unset. Never part of a wave, and never left to shoot for the boss win. */
  goldenTarget?: GoldenTargetSpot
  trackTable: ArcTable
  /** Terrain as drawn, not `heightFn`. */
  groundFn: HeightFunction
  /** What the boss stands on: `groundFn`, or the level's `standOn` over it (Antarctica's broken shelf, #1566). */
  bossGround?: HeightFunction
  /** The level's finale. */
  boss?: LevelConfig['boss']
  /** The ride's speeds and structure scale: waves are placed where the rider will be looking (`RideAhead`). */
  rideSpeeds: RideSpeeds
  trackScale: number
  walls?: readonly WallSurface[]
  /** An interior's walls and roof: every placement stays inside them. */
  bounds?: PlacementBounds
  /** Landmarks a ground enemy stood away from the track keeps out of (`BiomeDefinition.keepOff`). */
  keepOff?: readonly KeepOff[]
  /** Moves an air enemy's spot out of the world's buildings (`BiomeDefinition.clearAir`). */
  clearAir?: SpotClearer
  /** Moves a ground enemy's trackside spot onto open ground (`BiomeDefinition.clearGround`). */
  clearGround?: SpotClearer
  /** The track's hard route (#720), where a hard-route wave arrives; null without a junction. */
  hardRoute?: HardRoute | null
  /** The track's tow, for its boss to carry the car (#1426). */
  tow?: TowMechanic
  /** The track's dark sections: a `darkFloor` wave stands on one's floor. */
  darkSections?: readonly DarkSectionSpec[]
  /** The raised top a `perch` wave hangs over (`BiomeDefinition.perch`). */
  perch?: PerchSpec
  /** Level 2's dune slip (#1364): the desert's rules and the dune a `slip` wave crosses the foot of, placed by the scene from the wave's start. */
  slip?: PlacedSlip
  /** The crash pad seats a wave's `pads` members sit on (`BiomeDefinition.pads`). */
  pads?: readonly CrashPad[]
  /** The timber sets a `roost` wave hangs under (`BiomeDefinition.roost`). */
  roost?: RoostSpec
  /** Where a `spill` wave flies out from (`BiomeDefinition.spill`). */
  spill?: SpillSource
  /** The slots a `breakOut` wave leaps from (`BiomeDefinition.breakOut`). */
  breakOut?: readonly BreakOutSlot[]
  /** The rope bridge a `bridge` wave stands on (`BiomeDefinition.bridge`). */
  bridge?: BridgeSpec
  /** The Rogue Wave a `surf` wave rides (`BiomeDefinition.surf`). */
  surf?: SurfSpec
  /** Deals a `spotter` wave's squad from its seeded rng (`BiomeDefinition.squad`: the city's, #1404), so its rules ship in that world's chunk. */
  squad?: (rng: () => number) => Squad
  /** Plans a `wakes` wave's furrows (`BiomeDefinition.wake`: the desert's, #1361), so its rules ship in that world's chunk. */
  planWake?: typeof planWake
}

interface SpawnedEnemy {
  id: string
  type: EnemyType | 'goldenBalloon'
  /** Scatter and wall waves only: formation and trackside members are placed from their slot when the wave activates. */
  position: THREE.Vector3 | null
  slot: FormationSlot | null
  trackside: TracksideSlot | null
  wall?: WallSlot
  /** A swarm member or a bystander: its wall is picked when the wave activates. */
  swarm?: SwarmSlot
  /** A `darkFloor` wave's member: its spot on the floor is picked when the wave activates. */
  floorSlot?: FloorSlot
  /** A `perch` wave's member: its spot over the perch, placed when the wave activates. */
  perchSlot?: PerchSlot
  /** A `slip` wave's member: its spot on the dune's run-out, placed when the wave activates. */
  slipSlot?: SlipSlot
  /** A `surf` wave's shark: its mark along the Rogue Wave's crest. */
  surfSlot?: number
  /** A `spill` wave's member: flung from the landmark's rim when the wave activates. */
  spillSlot?: SpillSlot
  /** A `breakOut` wave's member: its slot is the next one the rider comes to when the wave activates. */
  breakOut?: true
  /** A `bridge` wave's member: its spot on level 8's rope bridge (#1417). */
  bridgeSlot?: BridgeSlot
  /** A `tunnel` wave's member: its spot in the tube, placed when the wave activates. */
  tubeSlot?: TubeSlot
  /** A `roost` wave's member: its place in the roost (one to a set), hung when the wave activates. */
  roostSlot?: number
  scoreValue: number
  radius: number
  waveIndex: number
  /** Comes with its wave, never a target (#518): out of the counts and the wave's placement. */
  bystander?: boolean
  /** A balloon's callable colour (the Barker's Call, #1367); others ignore it. */
  colour?: number
  /** One of its wave's `wakes` (#1361): travels under the sand to its trackside slot, its path planned at activation. */
  underSand?: boolean
  /** One of its wave's `pads` (#1394): sits on this crash pad seat (`pads`) instead of its trackside slot. */
  seat?: number
  /** Its wave's spotter (#1404, `EnemyWave.spotter`): carries the squad's searchlight. */
  spotter?: boolean
  /** One of its wave's `carriers` (#1612): carries a spider clutch. */
  carries?: boolean
  /** Its `shoal` wave's hunting shark (#1921): placed at the wave's `shoal.hunter`, apart from the fish. */
  hunter?: boolean
}

interface Placed {
  position: THREE.Vector3
  entry?: EnemyEntry
  motion?: FormationMotion
  wall?: WallSlot
  orbit?: SwimOrbit
  floor?: EnemyFloor
  surf?: number
  /** Seconds after it mounts that it appears (a break-out wave's member waits for the rider). */
  after?: number
  /** Drawn at this share of its size (`EnemyProps.scale`): a `tunnel` wave's, to fit the tube, or a formation wave's `scale`. */
  scale?: number
  wake?: SandWake
  pad?: CrashPad
  bridge?: BridgeSlot
}

const NO_WALLS: readonly WallSurface[] = []
const NO_DARK_SECTIONS: readonly DarkSectionSpec[] = []
const NO_BREAK_OUT: readonly BreakOutSlot[] = []
/** Seconds between looks for enemies gone out of the rest of the run's reach (`LEAVES_UNSEEN`, #2173). */
const LEAVE_CHECK_SECONDS = 0.5

const toVector3 = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z)

/** An enemy that joined mid-run (`joinEnemy.ts`): flying in from where it came out of another. */
interface JoinedEnemy {
  id: string
  type: EnemyType
  position: THREE.Vector3
  entry: EnemyEntry
  rebuilt?: boolean
}

/** Whether a trackside wave's slot `i` of `total` is one of its `crew` repair drones (#1613): spread evenly through its bots. */
function crewSlot(i: number, crew: number, total: number): boolean {
  return Math.floor(((i + 1) * crew) / total + 0.5) > Math.floor((i * crew) / total + 0.5)
}

/** Every enemy of the level: scatter positions now, formation and trackside slots for placement at activation. */
function generateEnemies(
  waves: EnemyWave[],
  heightFn: HeightFunction,
  rng: Rng,
  table: ArcTable,
  walls: readonly WallSurface[],
  bridge?: BridgeSpec,
  slip?: PlacedSlip,
  surf?: SurfSpec,
): SpawnedEnemy[] {
  const enemies: SpawnedEnemy[] = []
  let id = 0
  let spills = 0
  // Numbered in wave order, and coloured by number: a wave's balloons run round the colour wheel (`balloonColour`).
  const next = () => ({ id: `enemy-${id}`, colour: balloonColour(id++) })

  for (let waveIdx = 0; waveIdx < waves.length; waveIdx++) {
    const wave = waves[waveIdx]
    const base = { type: wave.type, scoreValue: SCORE_VALUES[wave.type], radius: ENEMY_RADII[wave.type], waveIndex: waveIdx }
    const { surface, scatter } = ENEMY_PLACEMENT[wave.type]
    if (wave.bystanders) {
      const { type, count } = wave.bystanders
      needWalls(walls)
      // Their wall is picked when the wave activates, like a swarm's.
      for (const swarm of bystanderSlots(count, rng)) {
        enemies.push({
          id: `bystander-${id++}`, type, position: null, slot: null, trackside: null, swarm, scoreValue: 0, radius: ENEMY_RADII[type], waveIndex: waveIdx, bystander: true,
        })
      }
    }
    if (wave.tunnel) {
      for (const tubeSlot of tubeSlots(wave.count, rng)) {
        enemies.push({ id: `enemy-${id++}`, position: null, slot: null, trackside: null, tubeSlot, ...base })
      }
      continue
    }
    if (wave.roost) {
      if (wave.type !== 'bat' || (wave.formation && wave.formation !== 'scatter')) throw new Error('a roost hangs bats, no formation')
      for (let roostSlot = 0; roostSlot < wave.count; roostSlot++) enemies.push({ ...next(), position: null, slot: null, trackside: null, roostSlot, ...base })
      continue
    }
    if (wave.darkFloor) {
      for (const floorSlot of darkFloorSlots(wave.count, rng)) {
        enemies.push({ ...next(), position: null, slot: null, trackside: null, floorSlot, ...base })
      }
      continue
    }
    if (wave.slip) {
      if (!slip) throw new Error("a slip wave needs the biome's slip")
      for (const slipSlot of slip.spec.slots(wave.count, rng)) {
        enemies.push({ ...next(), position: null, slot: null, trackside: null, slipSlot, ...base })
      }
      continue
    }
    if (wave.surf) {
      if (!surf) throw new Error("a surf wave needs the biome's Rogue Wave")
      for (const surfSlot of surf.slots(wave.count, rng)) {
        enemies.push({ id: `enemy-${id++}`, position: null, slot: null, trackside: null, surfSlot, ...base })
      }
      continue
    }
    if (wave.breakOut) {
      for (let i = 0; i < wave.count; i++) enemies.push({ id: `enemy-${id++}`, position: null, slot: null, trackside: null, breakOut: true, ...base })
      continue
    }
    if (wave.perch) {
      for (const perchSlot of perchSlots(wave.count, rng)) {
        enemies.push({ ...next(), position: null, slot: null, trackside: null, perchSlot, ...base })
      }
      continue
    }
    if (wave.spill) {
      for (const spillSlot of spillSlots(wave.count, spills++, rng)) {
        enemies.push({ ...next(), position: null, slot: null, trackside: null, spillSlot, ...base })
      }
      continue
    }
    if (wave.bridge) {
      if (!bridge) throw new Error("a bridge wave needs the biome's bridge")
      for (const bridgeSlot of bridge.slots(wave.count, rng)) {
        enemies.push({ ...next(), position: null, slot: null, trackside: null, bridgeSlot, ...base })
      }
      continue
    }
    if (scatter === 'wall') {
      for (const wall of wallSlots(wave.count, walls, rng)) {
        const position = toVector3(wallPoint(wall.wall, wall.u, wall.v, WALL_STANDOFF, { x: 0, y: 0, z: 0 }))
        enemies.push({ ...next(), position, slot: null, trackside: null, wall, ...base })
      }
      continue
    }
    if (scatter === 'swarm') {
      needWalls(walls)
      for (const swarm of swarmSlots(wave.count, rng, wave.formationSpread)) {
        enemies.push({ ...next(), position: null, slot: null, trackside: null, swarm, ...base })
      }
      continue
    }
    if (wave.formation && wave.formation !== 'scatter') {
      formationSlots(wave.formation, wave.count, rng, wave.formationSpread).forEach((slot, i) => {
        // A spotter wave's first member carries the searchlight (#1404): the V's point drone; a toucan wave's first `carriers`, spider clutches (#1612).
        enemies.push({ ...next(), position: null, slot, trackside: null, ...base, spotter: wave.spotter && i === 0, carries: i < (wave.carriers ?? 0) })
      })
      // A shoal's hunter (#1921): a line of one of its own, placed apart from the fish when the wave activates.
      if (wave.shoal) {
        for (const slot of formationSlots('line', 1, rng)) {
          enemies.push({ ...next(), position: null, slot, trackside: null, ...base, type: 'shark', scoreValue: SCORE_VALUES.shark, radius: ENEMY_RADII.shark, hunter: true })
        }
      }
      continue
    }
    if (scatter === 'trackside') {
      // Only a wave `wakesAllowed` sends wakes: `LevelRegistry.test.ts` holds every level to it.
      const wakes = wakeCount(wave)
      const pads = padCount(wave)
      const crew = wave.repairCrew ?? 0
      let own = 0
      tracksideSlots(wave.count + crew, surface, rng, wave.formationSpread).forEach((trackside, i) => {
        if (crewSlot(i, crew, wave.count + crew)) {
          enemies.push({ ...next(), position: null, slot: null, trackside, ...base, type: REPAIR.crew, scoreValue: SCORE_VALUES[REPAIR.crew], radius: ENEMY_RADII[REPAIR.crew] })
          return
        }
        const j = own++
        enemies.push({ ...next(), position: null, slot: null, trackside, ...base, underSand: j < wakes, seat: j < pads ? j : undefined })
      })
      continue
    }
    for (let i = 0; i < wave.count; i++) {
      const position = toVector3(readableScatterSpawn(wave.type, scatter, surface, table, heightFn, rng))
      enemies.push({ ...next(), position, slot: null, trackside: null, ...base })
    }
  }

  return enemies
}

type GoldenBalloonSpawn = SpawnedEnemy & { position: THREE.Vector3 }

function generateGoldenBalloons(
  count: number,
  heightFn: HeightFunction,
  rng: Rng,
  table: ArcTable,
): GoldenBalloonSpawn[] {
  const goldens: GoldenBalloonSpawn[] = []
  for (let i = 0; i < count; i++) {
    goldens.push({
      id: `golden-${i}`,
      type: 'goldenBalloon',
      position: toVector3(readableScatterSpawn('goldenBalloon', GOLDEN_BALLOON_SCATTER, 'air', table, heightFn, rng)),
      slot: null,
      trackside: null,
      scoreValue: GOLDEN_BALLOON.score,
      radius: 45,
      waveIndex: -1, // always visible
    })
  }
  return goldens
}

export default function EnemySpawner({
  waves,
  goldenBalloonCount = 0,
  goldenTarget,
  trackTable,
  groundFn,
  bossGround = groundFn,
  boss,
  rideSpeeds,
  trackScale,
  walls = NO_WALLS,
  bounds,
  keepOff,
  clearAir,
  clearGround,
  hardRoute,
  tow,
  darkSections = NO_DARK_SECTIONS,
  perch,
  slip,
  pads,
  roost,
  spill,
  breakOut = NO_BREAK_OUT,
  bridge,
  surf,
  squad: dealSquad,
  planWake,
}: EnemySpawnerProps) {
  const heightFn = useContext(TerrainContext)
  const { enemies: components, ShoalShimmer } = useWorld()
  const getThree = useThree((s) => s.get)
  const runSeed = useGameStore((s) => s.runSeed)
  // One stream per run: the same seed gives the same enemies and golden balloons.
  const { enemies, goldenBalloons } = useMemo(() => {
    const rng = createRng(runSeed)
    return {
      enemies: generateEnemies(waves, heightFn, rng, trackTable, walls, bridge, slip, surf),
      goldenBalloons: generateGoldenBalloons(goldenBalloonCount, heightFn, rng, trackTable),
    }
  }, [runSeed, waves, goldenBalloonCount, heightFn, trackTable, walls, slip, surf])
  useEffect(() => {
    // Formation and trackside members digest their seeded slots: their world positions depend on where the rider is at activation.
    recordE2ESpawns([...enemies, ...goldenBalloons].map((e) => e.position ?? e.slot?.local ?? (e.swarm && { x: e.swarm.du, y: e.swarm.dv, z: 0 }) ?? (e.floorSlot && { x: e.floorSlot.along, y: 0, z: e.floorSlot.side }) ?? (e.perchSlot && { x: e.perchSlot.u, y: e.perchSlot.h, z: e.perchSlot.v }) ?? (e.breakOut && { x: 0, y: 0, z: 0 }) ?? (e.slipSlot && { x: e.slipSlot.a, y: 0, z: e.slipSlot.b }) ?? (e.surfSlot !== undefined ? { x: e.surfSlot, y: 0, z: 0 } : undefined) ?? (e.roostSlot !== undefined ? { x: e.roostSlot, y: 0, z: 0 } : undefined) ?? (e.spillSlot && { x: e.spillSlot.angle, y: e.spillSlot.out, z: 0 }) ?? (e.tubeSlot && { x: e.tubeSlot.along, y: e.tubeSlot.up, z: e.tubeSlot.out }) ?? (e.bridgeSlot && { x: e.bridgeSlot.u, y: 0, z: e.bridgeSlot.v }) ?? { x: e.trackside!.ahead, y: 0, z: e.trackside!.side }))
  }, [enemies, goldenBalloons])
  // The ground a scorpion's kill draws crows down onto (#1366): clear of every route's rails and the landmarks.
  useEffect(() => {
    const tracks = hardRoute ? [buildTrackIndex(trackTable), buildTrackIndex(hardRoute.table)] : [buildTrackIndex(trackTable)]
    const ground = { tracks, keepOff: keepOff ?? [], groundAt: heightFn }
    CARRION_GROUND.current = ground
    return () => {
      if (CARRION_GROUND.current === ground) CARRION_GROUND.current = null
    }
  }, [trackTable, hardRoute, keepOff, heightFn])
  const phase = useGameStore((s) => s.phase)

  const waveDelays = useMemo(() => waves.map((w) => w.spawnDelay ?? 0), [waves])
  // The ride a run takes from GO, so each wave knows how far the rider goes while it flies in and before the next one.
  const rideAhead = useMemo(
    () => rideAheadOfWaves(trackTable, rideSpeeds, waves, boss?.at, trackScale),
    [trackTable, rideSpeeds, waves, boss?.at, trackScale],
  )

  const [generation, setGeneration] = useState(0)
  // Each roost wave's roost (#1610), fresh for every run as its bats remount, hung as its wave comes (`placeMembers`).
  const roosts = useMemo(() => {
    const byWave = new Map<number, Roost>()
    waves.forEach((w, i) => {
      if (w.roost && roost) byWave.set(i, roost.create(w.count))
    })
    return byWave
  }, [waves, roost, runSeed, generation])

  const placeMembers = useCallback(
    (table: ArcTable, wave: EnemyWave, ride: RideAhead, members: SpawnedEnemy[], riderIndex: number, camera: Vec3, narrow: NarrowView | undefined, out: readonly EnemyOut[]): [string, Placed][] => {
      // A shark's circle, clear of the rails, the stacks and the shore (#922), for a trackside shoal or a formation line (#1186):
      // its own stream, so the placement's is unchanged. Undefined for a type that doesn't circle.
      const band = ORBITS[wave.type]
      const orbit = band && ((at: Vec3, id: string) =>
        placeOrbit(at, band, { index: buildTrackIndex(table), keepOff: keepOff ?? [], groundFn }, createRng(runSeed ^ hashString(`orbit:${id}`))))
      if (members[0]?.tubeSlot) {
        const placed = placeInTube(table, riderIndex, trackScale, members.map((e) => e.tubeSlot!))
        return members.map((e, i) => [e.id, { position: toVector3(placed[i]), motion: { kind: 'hang' }, scale: TUBE_BALLOON_SCALE * trackScale }])
      }
      if (members[0]?.roostSlot !== undefined) {
        if (!roost) throw new Error("a roost wave needs the biome's roost")
        const placed = roost.hang(roosts.get(members[0].waveIndex)!, table, riderIndex, roosts.values(), lastShot.serial)
        return members.map((e, i) => [e.id, { position: toVector3(placed[e.roostSlot!] ?? placed[i]), scale: roost.scale }])
      }
      if (members[0]?.floorSlot) {
        const placed = placeOnDarkFloor(table, riderIndex, darkSections, members.map((e) => e.floorSlot!))
        return members.map((e, i) => [e.id, { position: toVector3(placed[i].position), floor: placed[i].floor }])
      }
      if (members[0]?.surfSlot !== undefined) {
        // In the Rogue Wave's face where it is now: the sharks ride it from here (`Shark`).
        return members.map((e) => [e.id, { position: toVector3(surf!.pointAt(e.surfSlot!, table.s[riderIndex], { x: 0, y: 0, z: 0 })), surf: e.surfSlot }])
      }
      if (members[0]?.perchSlot) {
        if (!perch) throw new Error("a perch wave needs the biome's perch")
        const placed = placeOnPerch(perch, table, members.map((e) => e.perchSlot!))
        return members.map((e, i) => [e.id, { position: toVector3(placed[i].position), floor: placed[i].floor }])
      }
      if (members[0]?.slipSlot) {
        if (!slip) throw new Error("a slip wave needs the biome's slip")
        const placed = slip.spec.activate(slip.site, members.map((e) => e.id), members.map((e) => e.slipSlot!), groundFn)
        return members.map((e, i) => [e.id, { position: toVector3(placed[i]) }])
      }
      if (members[0]?.spillSlot) {
        if (!spill) throw new Error("a spill wave needs the biome's spill")
        const placed = placeSpill(spill(table.s[riderIndex], {} as SpillRing), members.map((e) => e.spillSlot!), camera)
        return members.map((e, i) => [e.id, { position: toVector3(placed[i].position), entry: { from: placed[i].from, spin: 0, seconds: SPILL_ENTRY_SECONDS } }])
      }
      if (members[0]?.breakOut) {
        if (members.length > breakOut.length) throw new Error(`a breakOut wave of ${members.length} needs as many of the biome's slots, not ${breakOut.length}`)
        return placeBreakOut(breakOut, table.s[riderIndex], members.length, ride).map(({ slot, after }, i) => {
          const { from, to } = breakOut[slot]
          return [members[i].id, { position: toVector3(to), entry: { from, spin: 0, seconds: BREAK_OUT_SECONDS }, after }]
        })
      }
      if (members[0]?.bridgeSlot) {
        return members.map((e) => [e.id, { position: toVector3(bridge!.restPoint(e.bridgeSlot!, { x: 0, y: 0, z: 0 })), bridge: e.bridgeSlot }])
      }
      if (members[0]?.trackside) {
        const placed = placeTracksideWave({
          table, riderIndex, camera, type: wave.type, groundFn, slots: members.map((e) => e.trackside!), ride, bounds, keepOff, clearGround, narrow, out,
        })
        const wakeWorld = { index: buildTrackIndex(table), keepOff: keepOff ?? [], groundFn }
        if (!pads && members.some((e) => e.seat !== undefined)) throw new Error("a pads wave needs the biome's crash pads")
        if (!planWake && members.some((e) => e.underSand)) throw new Error("a wakes wave needs the biome's wake")
        return members.map((e, i) => {
          const pad = e.seat === undefined ? undefined : pads![e.seat]
          return [e.id, {
            position: toVector3(pad ? pad.flight.from : placed[i]),
            pad,
            orbit: orbit?.(placed[i], e.id),
            wake: e.underSand ? planWake!(placed[i], camera, wakeWorld, createRng(runSeed ^ hashString(`wake:${e.id}`))) ?? undefined : undefined,
          }]
        })
      }
      if (members[0]?.swarm) {
        const slots = placeWallSwarm({ table, riderIndex, type: wave.type, walls, slots: members.map((e) => e.swarm!), ride, darkSections, lead: wave.swarmLead })
        return members.map((e, i) => {
          const wall = slots[i]
          return [e.id, { position: toVector3(wallPoint(wall.wall, wall.u, wall.v, ENEMY_PLACEMENT[wave.type].fit!.standoff, { x: 0, y: 0, z: 0 })), wall }]
        })
      }
      // On their walls already, where they enter: never pushed out of the near field.
      if (members[0]?.wall) return members.map((e) => [e.id, { position: e.position!, wall: e.wall }])
      if (!wave.formation || wave.formation === 'scatter') {
        // A scatter spot has no approach to be seen from, so the clearer takes the nearest open spot.
        const clear = ENEMY_PLACEMENT[wave.type].surface === 'air' && clearAir ? (p: Vec3) => clearAir(p) : (p: Vec3) => p
        return members.map((e) => [e.id, { position: toVector3(clear(clampToBounds(outsideNearField(e.position!, camera), bounds))) }])
      }
      const placed = placeFormationWave({
        table,
        riderIndex,
        camera,
        formation: wave.formation,
        origin: wave.formationOrigin,
        type: wave.type,
        groundFn,
        slots: members.map((e) => e.slot!),
        ride,
        bounds,
        clearAir,
        narrow,
        out,
      })
      return members.map((e, i) => {
        const p = placed[i]
        return [e.id, { position: toVector3(p.position), entry: ride.inPlace ? undefined : { from: p.from, spin: p.spin, seconds: p.entrySeconds }, motion: p.motion, floor: p.floor, orbit: orbit?.(p.position, e.id), scale: wave.scale }]
      })
    },
    [groundFn, bounds, keepOff, clearAir, clearGround, walls, runSeed, darkSections, perch, slip, roost, roosts, breakOut, bridge, pads, trackScale, spill, surf, planWake],
  )

  const placeWave = useCallback(
    (waveIdx: number, riderIndex: number, camera: Vec3, there: ReadonlyMap<string, Placed>): [string, Placed][] => {
      const wave = waves[waveIdx]
      // Read as the wave is placed, never watched: turning the phone moves nothing already out. Not for a `releasedBy` wave (it comes off the timetable its looks would be judged by) or an interior, whose walls already hold its waves in (level 6 only lost by it).
      const { width, height } = getThree().size
      const narrow = wave.releasedBy || bounds ? undefined : narrowView(width / height)
      const out = narrow ? enemies.flatMap((e): EnemyOut[] => {
        const at = e.bystander ? undefined : there.get(e.id)
        return at ? [{ position: at.position, type: e.type as EnemyType }] : []
      }) : []
      // A hard-route wave lines the branch: both tables sample the ride's t alike, so the rider's index holds on either.
      const table = wave.route ? hardRoute!.table : trackTable
      const ride = wave.route ? rideToMerge(hardRoute!, riderIndex, rideAhead[waveIdx]) : rideAhead[waveIdx]
      const inWave = enemies.filter((e) => e.waveIndex === waveIdx)
      const members = inWave.filter((e) => !e.bystander && !e.hunter)
      const bystanders = inWave.filter((e) => e.bystander)
      const placedMembers = placeMembers(table, wave, ride, members, riderIndex, camera, narrow, out)
      if (wave.shoal) {
        const hunters = inWave.filter((e) => e.hunter)
        const hunterWave: EnemyWave = { type: 'shark', count: hunters.length, formation: 'line', formationOrigin: wave.shoal.hunter }
        placedMembers.push(...placeMembers(table, hunterWave, ride, hunters, riderIndex, camera, narrow, out))
      }
      if (bystanders.length === 0) return placedMembers
      // Floor pests: the climbers go on the wall beside them, for belay duty (#1391).
      let near: Vec3 | undefined
      if (ENEMY_PLACEMENT[wave.type].surface === 'ground' && placedMembers.length) {
        near = { x: 0, y: 0, z: 0 }
        for (const [, p] of placedMembers) {
          near.x += p.position.x / placedMembers.length
          near.z += p.position.z / placedMembers.length
        }
      }
      const onWalls = placeWallClimbers({
        table, riderIndex, type: wave.bystanders!.type, walls, slots: bystanders.map((e) => e.swarm!), ride, near,
        beside: firstLanding(placedMembers.flatMap(([, p]) => (p.wall ? [p.wall] : []))),
      })
      const placedBystanders = onWalls.map((wall, i): [string, Placed] => [
        bystanders[i].id, { position: toVector3(wallPoint(wall.wall, wall.u, wall.v, WALL_STANDOFF, { x: 0, y: 0, z: 0 })), wall },
      ])
      return [...placedMembers, ...placedBystanders]
    },
    [waves, enemies, rideAhead, placeMembers, trackTable, hardRoute, walls, getThree, bounds],
  )

  // -1 with no waves (a Boss Rush stage, #1011): nothing is live from the start.
  const initialActiveWave = useMemo(
    () => waves.reduce((max, w, i) => ((w.spawnDelay ?? 0) === 0 ? i : max), waves.length ? 0 : -1),
    [waves],
  )
  const runId = useGameStore((s) => s.runId)
  // Waves live from the start are placed for the start of the track, where every run begins; `runId`: again each run, for the screen as it is then held.
  const initialPlacements = useMemo(() => {
    const start = trackPoint(trackTable, 0)
    const m = new Map<string, Placed>()
    for (let i = 0; i <= initialActiveWave; i++) {
      for (const [id, p] of placeWave(i, 0, start, m)) m.set(id, p)
    }
    return m
  }, [placeWave, initialActiveWave, trackTable, runId])
  const [placements, setPlacements] = useState(initialPlacements)
  // A new run or seed re-places during render, before stale positions mount.
  const [placedFor, setPlacedFor] = useState({ runId, initialPlacements })
  if (placedFor.runId !== runId || placedFor.initialPlacements !== initialPlacements) {
    setPlacedFor({ runId, initialPlacements })
    setPlacements(initialPlacements)
  }

  const [activeWaveIndex, setActiveWaveIndex] = useState(initialActiveWave)
  /** The labelled wave that has just arrived. */
  const [announcedWave, setAnnouncedWave] = useState<number | null>(
    phase === 'playing' && waves[0]?.waveLabel ? 0 : null,
  )
  const waveProgress = useRef(newWaveProgress(waves.length))
  /** Waves whose tell went out: a route wave's stays quiet while the switch is open. */
  const toldWaves = useRef(new Set<number>())
  /** Level time of the last wave tick, for the e2e probe. */
  const lastWaveTick = useRef<number | null>(null)
  /** The latest of each `releasedBy` event heard this run. */
  const released = useRef(new Map<string, WaveRelease>())
  /** Those events, `|`-joined: a stable effect dependency. */
  const releaseEvents = useMemo(() => [...new Set(waves.flatMap((w) => (w.releasedBy ? [w.releasedBy] : [])))].join('|'), [waves])
  const goneEnemies = useRef(new Set<string>())
  /** Counted enemies gone unshot (`onEscape`): misses. */
  const escapedEnemies = useRef(0)
  /** Golden balloons popped or floated off: outside the kill tally, but one still up is something left to shoot. */
  const goneGolden = useRef(new Set<string>())
  const bossBeaten = useRef(false)
  /** `run:cleared` went out this run (#961). */
  const cleared = useRef(false)
  /** Level time of the next boss-win check, every quarter second once the boss is beaten (#983). */
  const nextClearCheck = useRef(0)
  /** Level time of the next look for enemies gone out of reach (`LEAVES_UNSEEN`), and those found: they slip away. */
  const nextLeaveCheck = useRef(0)
  const leaving = useRef(new Set<string>())
  const leaves = useCallback((id: string) => leaving.current.has(id), [])
  const reach = useMemo(() => runReach(trackTable, rideSpeeds), [trackTable, rideSpeeds])
  const bossRideAt = useMemo(() => {
    if (!boss || !BOSS_SPECS[boss.type].arriveOnRide) return undefined
    const t = (s: number) => tAtDistance(trackTable, riddenAt(reach.profile, s - RIDE_ARRIVAL_LEAD_S))
    return { tell: t(boss.at - BOSS_SPECS[boss.type].tell.seconds), arrive: t(boss.at) }
  }, [boss, trackTable, reach])
  const goldenTargetAt = useMemo(() => {
    if (!goldenTarget) return null
    const p = goldenTargetPosition(trackTable, reach.profile, goldenTarget, new THREE.Vector3())
    // Never in the ground, whatever the terrain under the spot does.
    p.y = Math.max(p.y, groundFn(p.x, p.z) + GOLDEN_TARGET_RADIUS)
    return p
  }, [goldenTarget, trackTable, reach, groundFn])
  /** The counted enemies' kinds by id, to find them among the collision targets. */
  const enemyTypes = useMemo(() => new Map(enemies.flatMap((e) => (e.bystander ? [] : [[e.id, e.type as EnemyType] as const]))), [enemies])
  // A hard-route wave's members join the count when it arrives (`joinedEnemies`): an easy-route run never meets them.
  const totalEnemyCount = useMemo(() => enemies.filter((e) => !e.bystander && !waves[e.waveIndex].route).length, [enemies, waves])
  const joinedEnemies = useRef(0)
  const [joined, setJoined] = useState<JoinedEnemy[]>([])
  const joinedTypes = useRef(new Map<string, EnemyType>())
  /** Enemies the spawner itself mounted mid-run (`joinEnemy`): numbers their ids apart from split-off targets'. */
  const mountedJoins = useRef(0)

  const runRef = useRef(runId)
  const firstWaveAnnounced = useRef(phase === 'playing')
  // Each spotter wave's squad (#1404), fresh for every run (a restart too) as its drones remount, its sweep seeded from the run and the wave.
  const squads = useMemo(() => {
    const byWave = new Map<number, Squad>()
    waves.forEach((w, i) => {
      if (w.spotter) {
        if (!dealSquad) throw new Error("a spotter wave needs the biome's squad")
        byWave.set(i, dealSquad(createRng(runSeed ^ hashString(`squad:${i}`))))
      }
    })
    return byWave
  }, [waves, runSeed, generation, dealSquad])
  useEffect(() => recordE2ESquads(squads), [squads])

  // Each merge wave's flock (#1401, thunderheads), fresh for every run as its puffs remount.
  const flocks = useMemo(() => waves.map((w) => (w.merge ? createFlock() : undefined)), [waves, runSeed, generation])
  // Each shoal wave's shoal (#1921), fresh for every run as its fish remount; every swimming shark can set one off.
  const shoals = useMemo(() => waves.map((w): Shoal | undefined => (w.shoal ? [] : undefined)), [waves, runSeed, generation])
  const liveShoals = useMemo(() => shoals.filter((s) => s !== undefined), [shoals])

  // A new run (Restart from pause included) resets the waves and remounts the enemies and the boss.
  useEffect(() => {
    if (runRef.current === runId) return
    runRef.current = runId
    setActiveWaveIndex(initialActiveWave)
    setAnnouncedWave(null)
    firstWaveAnnounced.current = false
    waveProgress.current = newWaveProgress(waves.length)
    toldWaves.current.clear()
    lastWaveTick.current = null
    released.current.clear()
    goneEnemies.current.clear()
    escapedEnemies.current = 0
    goneGolden.current.clear()
    bossBeaten.current = false
    cleared.current = false
    nextClearCheck.current = 0
    nextLeaveCheck.current = 0
    leaving.current.clear()
    joinedEnemies.current = 0
    joinedTypes.current.clear()
    mountedJoins.current = 0
    setJoined([])
    useGameStore.getState().setEnemyCounts(0, totalEnemyCount)
    setGeneration((g) => g + 1)
  }, [runId, initialActiveWave, waves, totalEnemyCount])

  // Also after a resume, when the run was paused during its countdown.
  useEffect(() => {
    if (phase !== 'playing' || firstWaveAnnounced.current) return
    firstWaveAnnounced.current = true
    setAnnouncedWave(waves[0]?.waveLabel ? 0 : null)
  }, [phase, runId, waves])


  const setEnemyCounts = useGameStore((s) => s.setEnemyCounts)
  useEffect(() => {
    setEnemyCounts(0, totalEnemyCount)
  }, [totalEnemyCount, setEnemyCounts])

  useEffect(() => {
    if (announcedWave === null) return
    const t = setTimeout(() => setAnnouncedWave(null), 2000)
    return () => clearTimeout(t)
  }, [announcedWave])

  const publishCounts = useCallback(() => {
    const spawned = totalEnemyCount + joinedEnemies.current
    const { remaining, total, hit } = enemyCounts(spawned, goneEnemies.current.size, escapedEnemies.current)
    useGameStore.getState().setEnemyCounts(hit, total)
    return remaining
  }, [totalEnemyCount])

  /**
   * Places wave `i` ahead of the rider (once per run), mounts and announces it. A hard-route wave (#720) comes only on that
   * route, as soon as the switch is shot from its second on; false while the switch is still open, so it is asked again. A wave
   * `releasedBy` an event waits the same way until it is heard, and its members fly in from where it says (level 5's
   * Eruption from the plug's hole, #1379).
   */
  const activateWave = useCallback(
    (i: number): boolean => {
      if (!onRoute(waves[i], useGameStore.getState().route)) {
        const t = rideProgress()
        return t - Math.floor(t) >= hardRoute!.signT
      }
      const releasedBy = waves[i].releasedBy
      const release = releasedBy ? released.current.get(releasedBy) : undefined
      if (releasedBy && !release) return false
      const p = getThree().camera.position
      const camera = { x: p.x, y: p.y, z: p.z }
      const riderIndex = indexAtT(trackTable, rideProgress())
      setPlacements((prev) => {
        const first = enemies.find((e) => e.waveIndex === i)
        if (!first || prev.has(first.id)) return prev
        const next = new Map(prev)
        const there = new Map([...prev].filter(([id]) => !goneEnemies.current.has(id) && !leaving.current.has(id)))
        for (const [id, placed] of placeWave(i, riderIndex, camera, there)) {
          next.set(id, release && placed.entry ? { ...placed, entry: releasedEntry(placed.entry, release) } : placed)
        }
        return next
      })
      setActiveWaveIndex((a) => Math.max(a, i))
      if (waves[i].waveLabel) setAnnouncedWave(i)
      if (waves[i].weather) eventBus.emit('weather:start', waves[i].weather)
      if (waves[i].route) {
        joinedEnemies.current += waves[i].count
        publishCounts()
      }
      return true
    },
    [getThree, trackTable, hardRoute, enemies, placeWave, waves, publishCounts],
  )

  useEffect(() => {
    if (!releaseEvents) return
    const offs = releaseEvents.split('|').map((event) => {
      const onRelease = (e: unknown) => {
        const { at, extra } = e as WaveRelease
        released.current.set(event, { at: { ...at }, extra })
      }
      eventBus.on(event, onRelease)
      return () => eventBus.off(event, onRelease)
    })
    return () => offs.forEach((off) => off())
  }, [releaseEvents])

  // An enemy out of another joins the count; only a `mount` (#1339's ghosts) is mounted here, a `split` came mounted with its parent (#1608).
  useEffect(() => {
    const onJoin = (join: unknown) => {
      const ev = join as EnemyJoinEvent
      // A type this world's chunk doesn't have would be counted and never mounted, so the run would never clear.
      if (ev.kind === 'mount' && !components[ev.type]) return
      const ids = ev.kind === 'split' ? unjoinedIds(joinedTypes.current, ev.ids) : [`joined-${mountedJoins.current++}`]
      if (ids.length === 0) return
      for (const id of ids) joinedTypes.current.set(id, ev.type)
      joinedEnemies.current += ids.length
      publishCounts()
      if (ev.kind === 'split') return
      const { type, from, to, seconds, rebuilt } = ev
      setJoined((prev) => [...prev, { id: ids[0], type, position: toVector3(to), entry: { from, spin: 0, seconds }, rebuilt }])
    }
    eventBus.on(ENEMY_JOIN, onJoin)
    return () => eventBus.off(ENEMY_JOIN, onJoin)
  }, [publishCounts, components])

  useEffect(() => {
    registerE2EWaves(() => ({
      levelTime: RUN_SECONDS - useGameStore.getState().timeRemaining,
      due: nextWaveDue(waveDelays, waveProgress.current),
      lastTick: lastWaveTick.current,
      roosts,
      table: trackTable,
    }))
    return () => registerE2EWaves(null)
  }, [waveDelays, roosts, trackTable])
  const tellWave = useCallback((i: number) => {
    if (!onRoute(waves[i], useGameStore.getState().route)) return
    toldWaves.current.add(i)
    eventBus.emit('wave:incoming', waves[i].waveLabel, waveCardSize(waves, i))
  }, [waves])
  // On the level timer like the boss, so a pause holds them; the rendered phase keeps a restart from reading the last run's timer.
  useFrame(() => {
    const s = useGameStore.getState()
    if (phase !== 'playing' || s.phase !== 'playing') return
    const levelTime = RUN_SECONDS - s.timeRemaining
    tickWaves(waveDelays, levelTime, waveProgress.current, tellWave, activateWave)
    lastWaveTick.current = levelTime
    // An enemy that leaves once out of reach (#2173) slips away when the rest of the run never has it in range, in view and in sight.
    if (levelTime >= nextLeaveCheck.current) {
      nextLeaveCheck.current = levelTime + LEAVE_CHECK_SECONDS
      const t = rideProgress()
      const eyeLift = Math.max(0, getThree().camera.position.y - trackTable.y[indexAtT(trackTable, t)])
      const targets = getCollisionTargets()
      for (let i = 0; i < targets.length; i++) {
        const type = enemyTypes.get(targets[i].id)
        if (type && LEAVES_UNSEEN.has(type) &&
          outOfReach(targets[i].getPosition(), ENEMY_SILHOUETTE[type], reach, groundFn, eyeLift, t, levelTime, maxReadableDistance(type))) leaving.current.add(targets[i].id)
      }
    }
    // The boss beaten with nothing left to shoot or still to come: GameTimer ends the run after the defeat's hold (#961).
    // An enemy the rest of the run never has in range, in view and in sight counts as gone (#983); a follower only when it
    // is also too far behind to fly back before the run ends (#1124).
    if (cleared.current || !bossBeaten.current || levelTime < nextClearCheck.current) return
    nextClearCheck.current = levelTime + 0.25
    const t = rideProgress()
    // Beaten over the tow, the run waits for the car to be set down on the rails, where the blimp lets go and crashes (#1890).
    if (tow && t >= tow.from && t < tow.to) return
    const targets = getCollisionTargets()
    const eye = getThree().camera.position
    const eyeLift = Math.max(0, eye.y - trackTable.y[indexAtT(trackTable, t)])
    let left = enemiesLeft(totalEnemyCount + joinedEnemies.current, goneEnemies.current.size, escapedEnemies.current)
    for (let i = 0; i < targets.length; i++) {
      const type = enemyTypes.get(targets[i].id) ?? joinedTypes.current.get(targets[i].id)
      const p = targets[i].getPosition()
      if (type && (LEAVES_WITH_BOSS.has(type) || (outOfReach(p, ENEMY_SILHOUETTE[type], reach, groundFn, eyeLift, t, levelTime, maxReadableDistance(type)) &&
        (!FOLLOWS_RIDER.has(type) || tooFarToFlyBack(eye.distanceTo(p), levelTime))))) left--
    }
    if (!nothingLeft(bossBeaten.current, left, goldenBalloons.length - goneGolden.current.size, nextWaveDue(waveDelays, waveProgress.current))) return
    cleared.current = true
    eventBus.emit('run:cleared')
  })

  useEffect(() => {
    // A boss whose defeat ends the run (#1498) clears it at the kill, whatever is still up.
    const endsRun = boss && BOSS_SPECS[boss.type].endsRun
    const onDefeated = () => {
      bossBeaten.current = true
      if (!endsRun || cleared.current) return
      cleared.current = true
      eventBus.emit('run:cleared', BOSS_KILL_HOLD_SECONDS)
    }
    eventBus.on('boss:defeated', onDefeated)
    return () => eventBus.off('boss:defeated', onDefeated)
  }, [boss])

  const onKill = useCallback(
    (id: string) => {
      goneEnemies.current.add(id)
      if (publishCounts() === 0) requestSlowMo('lastKill')
    },
    [publishCounts],
  )

  const onGoldenGone = useCallback((id: string) => { goneGolden.current.add(id) }, [])

  // Gone without a kill (a climber topped out, a target flown past): a miss, kept in the total but never a kill (#480,
  // #2101); no last-kill slow-mo. A bystander is in no count.
  const onEscape = useCallback(
    (id: string) => {
      escapedEnemies.current++
      recordE2EEscape(id)
      publishCounts()
    },
    [publishCounts],
  )

  useEffect(() => {
    if (announcedWave === null) return
    eventBus.emit('wave:announce', waves[announcedWave].waveLabel, waveCardSize(waves, announcedWave), toldWaves.current.has(announcedWave))
  }, [announcedWave, waves])

  return (
    <>
      {ShoalShimmer && liveShoals.map((shoal, i) => <ShoalShimmer key={`${i}-${generation}-${runSeed}`} shoal={shoal} />)}
      {enemies.map((enemy) => {
        const placed = enemy.waveIndex <= activeWaveIndex ? placements.get(enemy.id) : undefined
        const type = enemy.type as EnemyType
        const Component = components[type]
        if (!placed || !Component) return null
        return (
          <Component
            key={`${enemy.id}-${generation}-${runSeed}`}
            id={enemy.id}
            type={type}
            spawnPosition={placed.position}
            entry={placed.entry}
            motion={placed.motion}
            scoreValue={enemy.scoreValue}
            radius={enemy.radius}
            onKill={onKill}
            wall={placed.wall}
            orbit={placed.orbit}
            floor={placed.floor}
            surf={placed.surf}
            shoal={shoals[enemy.waveIndex]}
            shoals={liveShoals}
            after={placed.after}
            scale={placed.scale}
            wake={placed.wake}
            pad={placed.pad}
            bridge={placed.bridge}
            squad={squads.get(enemy.waveIndex)}
            spotter={enemy.spotter}
            carries={enemy.carries}
            roost={roosts.get(enemy.waveIndex)}
            roostIndex={enemy.roostSlot}
            flock={flocks[enemy.waveIndex]}
            onEscape={enemy.bystander ? undefined : onEscape}
            leaves={leaves}
            bystander={enemy.bystander}
            echo={waves[enemy.waveIndex].echo}
            colour={enemy.colour}
          />
        )
      })}
      {joined.map((enemy) => {
        const Component = components[enemy.type]
        return Component && (
          <Component
            key={`${enemy.id}-${generation}-${runSeed}`}
            id={enemy.id}
            type={enemy.type}
            spawnPosition={enemy.position}
            entry={enemy.entry}
            scoreValue={SCORE_VALUES[enemy.type]}
            radius={ENEMY_RADII[enemy.type]}
            onKill={onKill}
            onEscape={onEscape}
            rebuilt={enemy.rebuilt}
          />
        )
      })}
      {goldenBalloons.map((gb) => (
        <GoldenBalloon
          key={`${gb.id}-${generation}-${runSeed}`}
          id={gb.id}
          type="balloon"
          spawnPosition={gb.position}
          scoreValue={gb.scoreValue}
          radius={gb.radius}
          onKill={onGoldenGone}
          onEscape={onGoldenGone}
        />
      ))}
      {goldenTargetAt && (
        <GoldenTarget
          key={`golden-target-${generation}-${runSeed}`}
          position={goldenTargetAt}
          until={boss ? boss.at - BOSS_SPECS[boss.type].tell.seconds : RUN_SECONDS}
        />
      )}
      {boss && (
        <BossSpawner
          key={`boss-${generation}-${runSeed}`}
          boss={boss}
          track={trackTable}
          groundFn={bossGround}
          rideAt={bossRideAt}
          tow={tow}
        />
      )}
    </>
  )
}

