/**
 * What a level's waves are made of (#2971): every enemy dealt from the run's seed before the ride starts, each with its spot or
 * the slot `wavePlacement.ts` places it from when its wave comes. Pure: no React, three.js or DOM.
 */
import type { EnemyType, EnemyWave } from '@/types/level'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Rng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import { GOLDEN_BALLOON, REPAIR, SCORE_VALUES, padCount, wakeCount } from '@/levels/scoring'
import { balloonColour } from '@/levels/barkerCall'
import { tubeSlots, type TubeSlot } from '@/track/mirrorMaze'
import { ENEMY_RADII } from './enemyRadii'
import { formationSlots, tracksideSlots, type FormationSlot, type TracksideSlot } from './spawnPlacement'
import {
  ENEMY_PLACEMENT, GOLDEN_BALLOON_SCATTER, WALL_STANDOFF, bystanderSlots, needWalls, readableScatterSpawn, swarmSlots, wallPoint, wallSlots, type SwarmSlot, type WallSlot,
} from './enemyPlacement'
import { darkFloorSlots, type FloorSlot } from './darkFloor'
import { perchSlots, type PerchSlot } from './perch'
import type { SlipSlot } from './slipSpec'
import { spillSlots, type SpillSlot } from './spill'
import type { BridgeSlot } from './bridgeSpec'
import type { WaveWorld } from './wavePlacement'

export interface SpawnedEnemy {
  id: string
  type: EnemyType | 'goldenBalloon'
  /** Scatter and wall waves only: formation and trackside members are placed from their slot when the wave activates. */
  position: Vec3 | null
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
  /** A `tunnel` or `loop` wave's member: its spot in the tube or round the loop, placed when the wave activates. */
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

/** Every enemy of the level, in wave order off one rng: scatter positions now, every other wave's slots for placement at activation. */
export function generateEnemies(
  waves: readonly EnemyWave[],
  heightFn: HeightFunction,
  rng: Rng,
  { trackTable, walls = [], bridge, slip, surf }: Pick<WaveWorld, 'trackTable' | 'walls' | 'bridge' | 'slip' | 'surf'>,
): SpawnedEnemy[] {
  const enemies: SpawnedEnemy[] = []
  let id = 0
  let spills = 0
  for (let waveIdx = 0; waveIdx < waves.length; waveIdx++) {
    const wave = waves[waveIdx]
    const base = { position: null, slot: null, trackside: null, type: wave.type, scoreValue: SCORE_VALUES[wave.type], radius: ENEMY_RADII[wave.type], waveIndex: waveIdx }
    // Numbered in wave order, and coloured by number: a wave's balloons run round the colour wheel (`balloonColour`).
    const add = (its: Partial<SpawnedEnemy>) => enemies.push({ ...base, id: `enemy-${id}`, colour: balloonColour(id++), ...its })
    const { surface, scatter } = ENEMY_PLACEMENT[wave.type]
    if (wave.bystanders) {
      const { type, count } = wave.bystanders
      needWalls(walls)
      // Their wall is picked when the wave activates, like a swarm's.
      for (const swarm of bystanderSlots(count, rng)) {
        enemies.push({
          ...base, id: `bystander-${id++}`, type, swarm, scoreValue: 0, radius: ENEMY_RADII[type], bystander: true,
        })
      }
    }
    if (wave.tunnel || wave.loop) {
      for (const tubeSlot of tubeSlots(wave.count, rng)) {
        add({ tubeSlot })
      }
      continue
    }
    if (wave.roost) {
      if (wave.type !== 'bat' || (wave.formation && wave.formation !== 'scatter')) throw new Error('a roost hangs bats, no formation')
      for (let roostSlot = 0; roostSlot < wave.count; roostSlot++) add({ roostSlot })
      continue
    }
    if (wave.darkFloor) {
      for (const floorSlot of darkFloorSlots(wave.count, rng)) {
        add({ floorSlot })
      }
      continue
    }
    if (wave.slip) {
      if (!slip) throw new Error("a slip wave needs the biome's slip")
      for (const slipSlot of slip.spec.slots(wave.count, rng)) {
        add({ slipSlot })
      }
      continue
    }
    if (wave.surf) {
      if (!surf) throw new Error("a surf wave needs the biome's Rogue Wave")
      for (const surfSlot of surf.slots(wave.count, rng)) {
        add({ surfSlot })
      }
      continue
    }
    if (wave.breakOut) {
      for (let i = 0; i < wave.count; i++) add({ breakOut: true })
      continue
    }
    if (wave.perch) {
      for (const perchSlot of perchSlots(wave.count, rng)) {
        add({ perchSlot })
      }
      continue
    }
    if (wave.spill) {
      for (const spillSlot of spillSlots(wave.count, spills++, rng)) {
        add({ spillSlot })
      }
      continue
    }
    if (wave.bridge) {
      if (!bridge) throw new Error("a bridge wave needs the biome's bridge")
      for (const bridgeSlot of bridge.slots(wave.count, rng)) {
        add({ bridgeSlot })
      }
      continue
    }
    if (scatter === 'wall') {
      for (const wall of wallSlots(wave.count, walls, rng)) {
        const position = wallPoint(wall.wall, wall.u, wall.v, WALL_STANDOFF, { x: 0, y: 0, z: 0 })
        add({ position, wall })
      }
      continue
    }
    if (scatter === 'swarm') {
      needWalls(walls)
      for (const swarm of swarmSlots(wave.count, rng, wave.formationSpread)) {
        add({ swarm })
      }
      continue
    }
    if (wave.formation && wave.formation !== 'scatter') {
      formationSlots(wave.formation, wave.count, rng, wave.formationSpread).forEach((slot, i) => {
        // A spotter wave's first member carries the searchlight (#1404): the V's point drone; a toucan wave's first `carriers`, spider clutches (#1612).
        add({ slot, spotter: wave.spotter && i === 0, carries: i < (wave.carriers ?? 0) })
      })
      // A shoal's hunter (#1921): a line of one of its own, placed apart from the fish when the wave activates.
      if (wave.shoal) {
        for (const slot of formationSlots('line', 1, rng)) {
          add({ slot, type: 'shark', scoreValue: SCORE_VALUES.shark, radius: ENEMY_RADII.shark, hunter: true })
        }
      }
      continue
    }
    if (scatter === 'trackside') {
      // Only a wave `wakesAllowed` sends wakes: `LevelRegistry.test.ts` holds every level to it.
      const wakes = wakeCount(wave)
      const pads = padCount(wave)
      const crew = wave.repairCrew ?? 0
      tracksideSlots(wave.count + crew, surface, rng, wave.formationSpread).forEach((trackside, i) => {
        // Its repair drones (#1613) come last: they are posted by the bots placed before them.
        const repairs = i >= wave.count
        add({
          trackside: { ...trackside, crew: repairs }, underSand: i < wakes, seat: i < pads ? i : undefined,
          ...(repairs && { type: REPAIR.crew, scoreValue: SCORE_VALUES[REPAIR.crew], radius: ENEMY_RADII[REPAIR.crew] }),
        })
      })
      continue
    }
    for (let i = 0; i < wave.count; i++) {
      const position = readableScatterSpawn(wave.type, scatter, surface, trackTable, heightFn, rng)
      add({ position })
    }
  }

  return enemies
}

/** A golden balloon: out from the start, whatever the waves do. */
export type GoldenBalloonSpawn = SpawnedEnemy & { position: Vec3 }

export function generateGoldenBalloons(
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
      position: readableScatterSpawn('goldenBalloon', GOLDEN_BALLOON_SCATTER, 'air', table, heightFn, rng),
      slot: null,
      trackside: null,
      scoreValue: GOLDEN_BALLOON.score,
      radius: 45,
      waveIndex: -1, // always visible
    })
  }
  return goldens
}

/** Where an enemy was dealt, for the e2e digest of a seed: its slot's numbers when its world position waits on the rider. */
export function seededSpot(e: SpawnedEnemy): Vec3 {
  if (e.position) return e.position
  if (e.slot) return e.slot.local
  if (e.swarm) return { x: e.swarm.du, y: e.swarm.dv, z: 0 }
  if (e.floorSlot) return { x: e.floorSlot.along, y: 0, z: e.floorSlot.side }
  if (e.perchSlot) return { x: e.perchSlot.u, y: e.perchSlot.h, z: e.perchSlot.v }
  if (e.breakOut) return { x: 0, y: 0, z: 0 }
  if (e.slipSlot) return { x: e.slipSlot.a, y: 0, z: e.slipSlot.b }
  if (e.surfSlot !== undefined) return { x: e.surfSlot, y: 0, z: 0 }
  if (e.roostSlot !== undefined) return { x: e.roostSlot, y: 0, z: 0 }
  if (e.spillSlot) return { x: e.spillSlot.angle, y: e.spillSlot.out, z: 0 }
  if (e.tubeSlot) return { x: e.tubeSlot.along, y: e.tubeSlot.up, z: e.tubeSlot.out }
  if (e.bridgeSlot) return { x: e.bridgeSlot.u, y: 0, z: e.bridgeSlot.v }
  return { x: e.trackside!.ahead, y: 0, z: e.trackside!.side }
}
