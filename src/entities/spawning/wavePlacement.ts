/**
 * Where a wave's enemies go as it comes (#2971): each kind of wave from its members' slots (`waveEnemies.ts`), the rider's spot
 * and what the world gives it (`WaveWorld`). Pure: no React, three.js or DOM.
 */
import type { DarkSectionSpec, EnemyType, EnemyWave, WallSurface } from '@/types/level'
import type { ArcTable } from '@/track/arcLength'
import type { HardRoute } from '@/track/mechanics'
import type { HeightFunction } from '@/utils/terrainNoise'
import type { Vec3 } from '@/utils/vec3'
import { createRng, hashString } from '@/utils/rng'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { TUBE_BALLOON_SCALE, placeInTube } from '@/track/mirrorMaze'
import { LOOP_BALLOON_SCALE, placeInLoop } from '@/track/loopBalloons'
import type { EnemyEntry } from '../enemies/EnemyBase'
import type { Roost } from '../enemies/batRoost'
import {
  clampToBounds, firstLanding, outsideNearField, placeFormationWave, placeTracksideWave, placeWallClimbers, placeWallSwarm, rideToMerge,
  type EnemyOut, type FormationMotion, type KeepOff, type PlacementBounds, type RideAhead, type SpotClearer,
} from './spawnPlacement'
import { ENEMY_PLACEMENT, WALL_STANDOFF, wallPoint, type WallSlot } from './enemyPlacement'
import { narrowView, type NarrowView } from './narrowView'
import { ORBITS, placeOrbit, type SwimOrbit } from './swimOrbit'
import type { SandWake, planWake } from './sandWake'
import type { CrashPad } from './padFlight.hot'
import { placeOnDarkFloor, type EnemyFloor } from './darkFloor'
import { placeOnPerch, type PerchSpec } from './perch'
import type { PlacedSlip } from './slipSpec'
import type { RoostSpec } from './roost'
import { placeSpill, SPILL_ENTRY_SECONDS, type SpillRing, type SpillSource } from './spill'
import type { BridgeSlot, BridgeSpec } from './bridgeSpec'
import type { SurfSpec } from './surfSpec'
import { BREAK_OUT_SECONDS, placeBreakOut, type BreakOutSlot } from './breakOut'
import type { SpawnedEnemy } from './waveEnemies'

/** Where a level's waves are placed: its track, its ground and what its world gives them to stand on, hang from or fly out of. */
export interface WaveWorld {
  trackTable: ArcTable
  /** Terrain as drawn, not `heightFn`. */
  groundFn: HeightFunction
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
  /** Plans a `wakes` wave's furrows (`BiomeDefinition.wake`: the desert's, #1361), so its rules ship in that world's chunk. */
  planWake?: typeof planWake
}

/** A placed enemy: what it mounts with. `P` is the component's own vector. */
export interface Placed<P extends Vec3 = Vec3> {
  position: P
  entry?: EnemyEntry
  motion?: FormationMotion
  wall?: WallSlot
  orbit?: SwimOrbit
  floor?: EnemyFloor
  surf?: number
  /** Seconds after it mounts that it appears (a break-out wave's member waits for the rider). */
  after?: number
  /** Drawn at this share of its size (`EnemyProps.scale`): a `tunnel` or `loop` wave's, to fit the ride, or a formation wave's `scale`. */
  scale?: number
  wake?: SandWake
  pad?: CrashPad
  bridge?: BridgeSlot
}

/** A run's waves, dealt and ready to place. */
export interface DealtWaves {
  waves: readonly EnemyWave[]
  enemies: readonly SpawnedEnemy[]
  /** Each wave's ride from the moment it comes (`rideAheadOfWaves`). */
  rideAhead: readonly RideAhead[]
  /** Each `roost` wave's roost, by wave index. */
  roosts: ReadonlyMap<number, Roost>
  runSeed: number
  world: WaveWorld
}

/** The rider as a wave comes. */
export interface WaveRider {
  /** The track sample the car is at. */
  index: number
  camera: Vec3
  /** The screen's width over its height. */
  aspect: number
  /** The last shot fired (`lastShot.serial`): a roost judges only later ones. */
  shotSerial: number
}

/** What every member of one wave is placed by: the rider, the route's own track and ride, and who is already out on an upright screen. */
interface Arrival extends WaveRider {
  table: ArcTable
  ride: RideAhead
  narrow: NarrowView | undefined
  out: readonly EnemyOut[]
}

type PlacedById = [string, Placed][]

function placeMembers({ roosts, runSeed, world }: DealtWaves, arrival: Arrival, wave: EnemyWave, members: readonly SpawnedEnemy[]): PlacedById {
  const { groundFn, trackScale, walls = [], bounds, keepOff, clearAir, clearGround, darkSections = [], perch, slip, pads, roost, spill, breakOut = [], bridge, surf, planWake } = world
  const { table, ride, index: riderIndex, camera, shotSerial, narrow, out } = arrival
  // A shark's circle, clear of the rails, the stacks and the shore (#922), for a trackside shoal or a formation line (#1186):
  // its own stream, so the placement's is unchanged. Undefined for a type that doesn't circle.
  const band = ORBITS[wave.type]
  const orbit = band && ((at: Vec3, id: string) =>
    placeOrbit(at, band, { index: buildTrackIndex(table), keepOff: keepOff ?? [], groundFn }, createRng(runSeed ^ hashString(`orbit:${id}`))))
  if (members[0]?.tubeSlot) {
    const slots = members.map((e) => e.tubeSlot!)
    const placed = wave.loop ? placeInLoop(table, riderIndex, trackScale, wave.loop, slots) : placeInTube(table, riderIndex, trackScale, slots)
    const scale = (wave.loop ? LOOP_BALLOON_SCALE : TUBE_BALLOON_SCALE) * trackScale
    return members.map((e, i) => [e.id, { position: placed[i], motion: { kind: 'hang' }, scale }])
  }
  if (members[0]?.roostSlot !== undefined) {
    if (!roost) throw new Error("a roost wave needs the biome's roost")
    const placed = roost.hang(roosts.get(members[0].waveIndex)!, table, riderIndex, roosts.values(), shotSerial)
    return members.map((e, i) => [e.id, { position: placed[e.roostSlot!] ?? placed[i], scale: roost.scale }])
  }
  if (members[0]?.floorSlot) {
    const placed = placeOnDarkFloor(table, riderIndex, darkSections, members.map((e) => e.floorSlot!))
    return members.map((e, i) => [e.id, { position: placed[i].position, floor: placed[i].floor }])
  }
  if (members[0]?.surfSlot !== undefined) {
    // In the Rogue Wave's face where it is now: the sharks ride it from here (`Shark`).
    return members.map((e) => [e.id, { position: surf!.pointAt(e.surfSlot!, table.s[riderIndex], { x: 0, y: 0, z: 0 }), surf: e.surfSlot }])
  }
  if (members[0]?.perchSlot) {
    if (!perch) throw new Error("a perch wave needs the biome's perch")
    const placed = placeOnPerch(perch, table, members.map((e) => e.perchSlot!))
    return members.map((e, i) => [e.id, { position: placed[i].position, floor: placed[i].floor }])
  }
  if (members[0]?.slipSlot) {
    const placed = slip!.spec.activate(slip!.site, members.map((e) => e.id), members.map((e) => e.slipSlot!), groundFn)
    return members.map((e, i) => [e.id, { position: placed[i] }])
  }
  if (members[0]?.spillSlot) {
    if (!spill) throw new Error("a spill wave needs the biome's spill")
    const placed = placeSpill(spill(table.s[riderIndex], {} as SpillRing), members.map((e) => e.spillSlot!), camera)
    return members.map((e, i) => [e.id, { position: placed[i].position, entry: { from: placed[i].from, spin: 0, seconds: SPILL_ENTRY_SECONDS } }])
  }
  if (members[0]?.breakOut) {
    if (members.length > breakOut.length) throw new Error(`a breakOut wave of ${members.length} needs as many of the biome's slots, not ${breakOut.length}`)
    return placeBreakOut(breakOut, table.s[riderIndex], members.length, ride).map(({ slot, after }, i) => {
      const { from, to } = breakOut[slot]
      return [members[i].id, { position: to, entry: { from, spin: 0, seconds: BREAK_OUT_SECONDS }, after }]
    })
  }
  if (members[0]?.bridgeSlot) {
    return members.map((e) => [e.id, { position: bridge!.restPoint(e.bridgeSlot!, { x: 0, y: 0, z: 0 }), bridge: e.bridgeSlot }])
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
        position: pad ? pad.flight.from : placed[i],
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
      return [e.id, { position: wallPoint(wall.wall, wall.u, wall.v, ENEMY_PLACEMENT[wave.type].fit!.standoff, { x: 0, y: 0, z: 0 }), wall }]
    })
  }
  // On their walls already, where they enter: never pushed out of the near field.
  if (members[0]?.wall) return members.map((e) => [e.id, { position: e.position!, wall: e.wall }])
  if (!wave.formation || wave.formation === 'scatter') {
    // A scatter spot has no approach to be seen from, so the clearer takes the nearest open spot.
    const clear = ENEMY_PLACEMENT[wave.type].surface === 'air' && clearAir ? (p: Vec3) => clearAir(p) : (p: Vec3) => p
    return members.map((e) => [e.id, { position: clear(clampToBounds(outsideNearField(e.position!, camera), bounds)) }])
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
    return [e.id, { position: p.position, entry: ride.inPlace ? undefined : { from: p.from, spin: p.spin, seconds: p.entrySeconds }, motion: p.motion, floor: p.floor, orbit: orbit?.(p.position, e.id), scale: wave.scale }]
  })
}

/**
 * Places wave `waveIdx` ahead of the rider, its hunter and its bystanders with it. `there`: who is up already, which an
 * upright screen's wave keeps clear of.
 */
export function placeWave(dealt: DealtWaves, waveIdx: number, rider: WaveRider, there: ReadonlyMap<string, Placed>): PlacedById {
  const { waves, enemies, rideAhead, world: { trackTable, hardRoute, walls = [], bounds } } = dealt
  const riderIndex = rider.index
  const wave = waves[waveIdx]
  // Read as the wave is placed, never watched: turning the phone moves nothing already out. Not for a `releasedBy` wave (it comes off the timetable its looks would be judged by) or an interior, whose walls already hold its waves in (level 6 only lost by it).
  const narrow = wave.releasedBy || bounds ? undefined : narrowView(rider.aspect)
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
  const arrival: Arrival = { ...rider, table, ride, narrow, out }
  const placedMembers = placeMembers(dealt, arrival, wave, members)
  if (wave.shoal) {
    const hunters = inWave.filter((e) => e.hunter)
    const hunterWave: EnemyWave = { type: 'shark', count: hunters.length, formation: 'line', formationOrigin: wave.shoal.hunter }
    placedMembers.push(...placeMembers(dealt, arrival, hunterWave, hunters))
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
  const placedBystanders = onWalls.map((wall, i): PlacedById[number] => [
    bystanders[i].id, { position: wallPoint(wall.wall, wall.u, wall.v, WALL_STANDOFF, { x: 0, y: 0, z: 0 }), wall },
  ])
  return [...placedMembers, ...placedBystanders]
}
