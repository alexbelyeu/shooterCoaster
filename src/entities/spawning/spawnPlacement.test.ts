import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { createRng } from '@/utils/rng'
import type { EnemyWave, Formation, RiddenLevel, WallSurface } from '@/types/level'
import { buildArcTable, type ArcTable } from '@/track/arcLength'
import { indexAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { hardRouteFor, withBackwards } from '@/track/mechanics'
import { MECHANICS_SPEEDS, buildMechanicsRide } from '@/track/elements/mechanicsRide'
import { backwards, placeMechanics } from '@/track/elements/mechanicElements'
import { RideBuilder } from '@/track/elements/rideBuilder'
import { bankedTurn } from '@/track/elements/elements'
import { createSplineCurve } from '@/track/curves/SplineCurve'
import { DEMO_EYE, buildDemoRide, markerT } from '@/track/elements/demoRide'
import { createSeatPose, seatPose } from '@/track/seatPose.hot'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { MIN_HORIZONTAL_FOV } from '@/track/cameraFov.hot'
import {
  AIR_CLEARANCE, ENTRY_SECONDS_MAX, FORMATIONS, RIDE_PACE_SLACK, facingBack, NEAR_FIELD, clampToBounds, clearOfKeepOff, entryPoint, formationFrame, formationSlots, groupStep,
  indexAhead, insideBounds, marchHeading, marchMoving, outsideNearField, placeFormationWave, placeTracksideWave, slotOffset, trackPoint,
  BESIDE_DROP, firstLanding, inRiderFrame, placeWallClimbers, placeWallSwarm, rideAheadOfWaves, rideToMerge, riderFrame, trackTangent, trackView, tracksideAhead, tracksideBand, tracksideSlots,
  type ChoreographedFormation, type RideAhead,
} from './spawnPlacement'
import type { Vec3 } from '@/utils/vec3'
import { REPAIR_CREW } from '@/entities/enemies/botRepair.hot'
import { narrowView } from './narrowView'
import {
  ENEMY_PLACEMENT, SWARM_SPACING, WALL_START_SPREAD, WATER_DEPTH, WATER_Y, bystanderSlots, readableScatterSpawn, swarmSlots, wallPoint,
  type ScatterBand,
} from './enemyPlacement'
import { TITAN_THROWS } from '../bosses/titanMotion.hot'
import { CLIMB } from '../enemies/climbMotion'
import { HOP } from '../enemies/hopGlideMotion'
import { BIOMES, biomeHeightFunction } from '@/levels/environments/biomeRegistry'
import { REFERENCE_FOV_DEG, ENEMY_SILHOUETTE, maxReadableDistance } from '../enemies/enemyReadability'
import { DRONE_CLEARANCE } from '../enemies/hoverDroneMotion'
import { cityTowers } from '@/levels/environments/biomes/city/cityLayout'
import { ORBITS, orbitPoint, placeOrbit } from './swimOrbit'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'

/** Share of trackside enemies in front of the rider on their approach, on every level (level 6's tight spline too, #543). */
const IN_FRONT_SHARE = 0.85

const choreographed = (f: Formation | undefined): f is ChoreographedFormation => !!f && f !== 'scatter'
const besideTrack = (w: EnemyWave) => !choreographed(w.formation) && ENEMY_PLACEMENT[w.type].scatter === 'trackside'

function world(level: RiddenLevel) {
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
  const heightFn = biomeHeightFunction(level.biome, trackSamples)
  const groundFn = drawnTerrain(level.biome, heightFn, trackSamples).surface
  // What EnemySpawner hands each wave: the ride from GO over its entry and its window.
  const { trackScale } = getTrackDimensions(level.track)
  const hardRoute = hardRouteFor(curve, level.track.mechanics)
  const rides = rideAheadOfWaves(table, rideModel(level.track, table), level.enemies, level.boss?.at, trackScale)
  const rideFor = (wave: EnemyWave) => rides[level.enemies.indexOf(wave)]
  // A hard-route wave (#720) is placed along the hard route's table.
  const tableFor = (wave: EnemyWave) => (wave.route ? hardRoute!.table : table)
  return { level, table, tableFor, groundFn, rideFor, trackScale, bounds: BIOMES[level.biome].bounds, keepOff: BIOMES[level.biome].keepOff?.(groundFn, table) ?? [] }
}

const STILL: RideAhead = { entry: 0, window: 0, trackScale: 1 }

const worlds = shippedLevels().filter((l) => l.enemies.some((w) => choreographed(w.formation))).map(world)
const tracksideWorlds = shippedLevels().filter((l) => l.enemies.some(besideTrack)).map(world)

const STATION_CLEAR = 200

const RIDER_FRACTIONS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** Horizontal distance from `p` to the nearest rail of the lap. */
function railGap(table: ArcTable, p: Vec3): number {
  let gap = Infinity
  for (let i = 0; i < table.count; i++) gap = Math.min(gap, Math.hypot(p.x - table.x[i], p.z - table.z[i]))
  return gap
}

function nearestIndex(table: ArcTable, p: Vec3): number {
  let best = 0
  for (let i = 1; i < table.count; i++) if (dist(trackPoint(table, i), p) < dist(trackPoint(table, best), p)) best = i
  return best
}

describe('formationSlots', () => {
  it('is deterministic per seed and differs between seeds', () => {
    const a = formationSlots('v', 25, createRng(1337))
    const b = formationSlots('v', 25, createRng(1337))
    const c = formationSlots('v', 25, createRng(1338))
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('scales every slot by the wave spread (#1059)', () => {
    const a = formationSlots('spiral', 12, createRng(1337))
    const b = formationSlots('spiral', 12, createRng(1337), 2)
    for (let i = 0; i < a.length; i++) {
      expect(b[i].local.x).toBeCloseTo(a[i].local.x * 2)
      expect(b[i].local.y).toBeCloseTo(a[i].local.y * 2)
      expect(b[i].local.z).toBeCloseTo(a[i].local.z * 2)
    }
  })

  it.each(Object.keys(FORMATIONS) as ChoreographedFormation[])('%s: keeps the count, groups no larger than the spec', (f) => {
    for (const count of [1, 7, 25, 50]) {
      const slots = formationSlots(f, count, createRng(1))
      expect(slots).toHaveLength(count)
      const sizes = new Map<number, number>()
      for (const s of slots) sizes.set(s.group, (sizes.get(s.group) ?? 0) + 1)
      for (const size of sizes.values()) expect(size).toBeLessThanOrEqual(FORMATIONS[f].groupSize)
      for (const s of slots) expect(s.groupSize).toBe(sizes.get(s.group))
    }
  })

  it('lays a V out leader first, arms alternating and trailing away', () => {
    const n = 9
    const slots = Array.from({ length: n }, (_, i) => slotOffset('v', i, n, 100))
    expect(slots[0]).toEqual({ x: 0, y: 0, z: 0 })
    for (let i = 1; i < n; i += 2) {
      const left = slots[i]
      const right = slots[i + 1]
      expect(left.x).toBeLessThan(0)
      expect(right.x).toBeCloseTo(-left.x)
      expect(right.z).toBeCloseTo(left.z)
      if (i > 1) expect(left.z).toBeGreaterThan(slots[i - 2].z)
    }
  })
})

describe('track frame', () => {
  const { table } = worlds[0]

  it('walks ahead around the loop', () => {
    const i = indexAhead(table, 100, 500)
    expect(table.s[i] - table.s[100]).toBeCloseTo(500, -1)
    const wrapped = indexAhead(table, table.count - 10, 500)
    expect(wrapped).toBeLessThan(table.count / 2)
  })

  it('anchors later groups further ahead, alternating sides', () => {
    const a = formationFrame(table, 0, 'line', 0, STILL, Infinity)
    const b = formationFrame(table, 0, 'line', 1, STILL, Infinity)
    expect(a.sideSign).toBe(1)
    expect(b.sideSign).toBe(-1)
    expect(nearestIndex(table, b.track)).toBeGreaterThan(nearestIndex(table, a.track))
    expect(Math.hypot(a.forward.x, a.forward.z)).toBeCloseTo(1)
    expect(a.forward.x * a.right.x + a.forward.z * a.right.z).toBeCloseTo(0)
  })
})

/** Cosine of the bearing of `p` off the view's horizontal look direction. */
function bearingCos(view: { eye: Vec3; dir: Vec3 }, p: Vec3): number {
  const d = { x: p.x - view.eye.x, z: p.z - view.eye.z }
  return (d.x * view.dir.x + d.z * view.dir.z) / (Math.hypot(d.x, d.z) * Math.hypot(view.dir.x, view.dir.z))
}

const HALF_FOV_COS = Math.cos((MIN_HORIZONTAL_FOV * Math.PI) / 360)

describe.each(worlds.map((w) => [w.level.id, w] as const))('%s formation waves', (_id, { level, table, groundFn, rideFor, trackScale, bounds }) => {
  const waves = level.enemies.filter((w) => choreographed(w.formation))

  // A row hung on the look (#2416) is laid for its own second of the ride: its own test, below.
  it.each(waves.filter((w) => !w.formationOrigin?.onLook).map((w) => [`${w.type} ${w.formation}`, w] as const))('%s: first group ahead of the rider once it has flown in, nothing in the near field or under the ground', (_name, wave) => {
    const formation = wave.formation as ChoreographedFormation
    const slots = formationSlots(formation, wave.count, createRng(1337))
    const surface = ENEMY_PLACEMENT[wave.type].surface
    const ride = rideFor(wave)
    for (const fraction of RIDER_FRACTIONS) {
      const riderIndex = Math.round(fraction * (table.count - 1))
      const camera = trackPoint(table, riderIndex)
      const landed = trackView(table, indexAhead(table, riderIndex, ride.entry), trackScale)
      const placed = placeFormationWave({ table, riderIndex, camera, formation, origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride, bounds })
      expect(placed).toHaveLength(wave.count)
      let ahead = 0
      placed.forEach((p, i) => {
        const ground = groundFn(p.position.x, p.position.z)
        // A column rides the rails' line, under the ground where the rails are (a tunnel), never below them unless its
        // wave hangs it there (level3's dragged jellyfish, held to the sea below).
        if (formation === 'column') expect(p.position.y).toBeGreaterThan(Math.min(ground, trackPoint(table, nearestIndex(table, p.position)).y) + Math.min(0, wave.formationOrigin?.up ?? 0))
        else if (surface === 'air') expect(p.position.y).toBeGreaterThanOrEqual(ground + AIR_CLEARANCE - 1e-6)
        else if (surface === 'water') expect(p.position.y).toBeGreaterThanOrEqual(WATER_Y)
        else expect(p.position.y).toBeGreaterThan(ground)
        expect(dist(p.position, camera)).toBeGreaterThanOrEqual(NEAR_FIELD - 1e-6)
        expect(dist(p.from, camera)).toBeGreaterThanOrEqual(NEAR_FIELD - 1e-6)
        expect(p.entrySeconds).toBeGreaterThanOrEqual(1)
        expect(p.entrySeconds).toBeLessThanOrEqual(2)
        if (formation === 'ring' || formation === 'column') expect(p.motion).toEqual({ kind: 'hold' })
        else if (formation === 'spiral') expect(p.motion).toBeUndefined()
        else {
          // One heading per group, so its shape holds.
          const leader = placed[slots.findIndex((s) => s.group === slots[i].group)]
          expect(marchHeading(p.motion)).toBeTypeOf('number')
          expect(p.motion).toEqual(leader.motion)
        }
        if (slots[i].group === 0 && bearingCos(landed, p.position) > 0) ahead++
      })
      const firstGroup = slots.filter((s) => s.group === 0).length
      expect(ahead).toBeGreaterThanOrEqual(Math.ceil(firstGroup * 0.8))
    }
  })

  it.each(waves.filter((w) => ENEMY_PLACEMENT[w.type].surface === 'ground').map((w) => [`${w.type} ${w.formation}`, w] as const))('%s: a ground pest hangs at its height only when its formation gives one (#2260)', (_name, wave) => {
    const formation = wave.formation as ChoreographedFormation
    const slots = formationSlots(formation, wave.count, createRng(1337))
    const riderIndex = Math.round(0.7 * (table.count - 1))
    const placed = placeFormationWave({ table, riderIndex, camera: trackPoint(table, riderIndex), formation, origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride: rideFor(wave), bounds })
    for (const { position, floor } of placed) expect(floor?.y).toBe(wave.formationOrigin?.up ? position.y : undefined)
  })

  // Skips `releasedBy` waves on purpose, not to loosen the guard: such a wave is placed from where the car is when its event comes
  // (level 6's stare pests under the Medusa's drag, level 5's Eruption), never from a turn, so there is no turn view to check it
  // against. The ride review checks those in its frames instead (`stone pests:` for the stare pests).
  it.each(waves.filter((w) => !w.releasedBy && !w.formationOrigin?.onLook && !rideFor(w).inPlace).map((w) => [`${w.type} ${w.formation}`, w] as const))('%s: activated on a turn, each group lands inside the view the rider has when it gets there', (_name, wave) => {
    const formation = wave.formation as ChoreographedFormation
    const slots = formationSlots(formation, wave.count, createRng(1337))
    const ride = rideFor(wave)
    const reach = maxReadableDistance(wave.type)
    const groups = slots.reduce((n, s) => Math.max(n, s.group + 1), 0)
    const step = groupStep(table, formation, groups, ride)
    let turns = 0
    for (let k = 0; k < 200; k++) {
      const riderIndex = Math.round((k / 200) * (table.count - 1))
      const now = trackView(table, riderIndex, trackScale)
      const landed = trackView(table, indexAhead(table, riderIndex, ride.entry), trackScale)
      if (bearingCos(now, { x: now.eye.x + landed.dir.x, y: 0, z: now.eye.z + landed.dir.z }) > Math.cos((15 * Math.PI) / 180)) continue
      turns++
      const placed = placeFormationWave({ table, riderIndex, camera: now.eye, formation, origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride })
      for (let g = 0; g < groups; g++) {
        const view = trackView(table, indexAhead(table, riderIndex, g * step + ride.entry), trackScale)
        const members = placed.filter((_, i) => slots[i].group === g).map((p) => p.position)
        const centre = members.reduce((c, p) => ({ x: c.x + p.x / members.length, y: c.y + p.y / members.length, z: c.z + p.z / members.length }), { x: 0, y: 0, z: 0 })
        expect(bearingCos(view, centre), `rider ${k / 200} group ${g}`).toBeGreaterThan(HALF_FOV_COS)
        if (ENEMY_PLACEMENT[wave.type].surface !== 'water') expect(dist(centre, view.eye)).toBeLessThan(reach)
      }
    }
    expect(turns).toBeGreaterThan(0)
  })

  // A balloon rides the wind (`balloonMotion.hot.ts`), never its V's march.
  const marching = waves.filter((w) => w.type !== 'balloon' && ['v', 'line', 'school'].includes(w.formation!))
  it.each(marching.map((w) => [`${w.type} ${w.formation}`, w] as const))('%s: each group marches once the rider reaches it, not from activation (#472)', (_name, wave) => {
    const formation = wave.formation as ChoreographedFormation
    const slots = formationSlots(formation, wave.count, createRng(1337))
    const ride = rideFor(wave)
    const groups = slots.reduce((n, s) => Math.max(n, s.group + 1), 0)
    const step = groupStep(table, formation, groups, ride)
    let waiting = 0
    let beyondReach = 0
    for (const fraction of RIDER_FRACTIONS) {
      const riderIndex = Math.round(fraction * (table.count - 1))
      const camera = trackView(table, riderIndex, trackScale).eye
      const placed = placeFormationWave({ table, riderIndex, camera, formation, origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride, bounds })
      for (let g = 0; g < groups; g++) {
        const { motion } = placed[slots.findIndex((s) => s.group === g)]
        const there = trackView(table, indexAhead(table, riderIndex, g * step + ride.entry), trackScale)
        expect(marchMoving(motion, there.eye), `rider ${fraction} group ${g}`).toBe(true)
        if (!marchMoving(motion, camera)) waiting++
        if (motion?.kind === 'march' && dist(motion.anchor, camera) > maxReadableDistance(wave.type)) beyondReach++
      }
    }
    // A group placed within reach of where its wave activates may march at once (level 4's lines, #1059).
    if (groups > 1 && beyondReach > 0) expect(waiting).toBeGreaterThan(0)
  })

  it.each(waves.map((w) => [`${w.type} ${w.formation}`, w] as const))('%s: groups spread over the window the rider covers', (_name, wave) => {
    const formation = wave.formation as ChoreographedFormation
    const ride = rideFor(wave)
    const groups = Math.ceil(wave.count / FORMATIONS[formation].groupSize)
    const step = groupStep(table, formation, groups, ride)
    expect(step).toBeGreaterThanOrEqual(FORMATIONS[formation].groupGap)
    expect((groups - 1) * step).toBeGreaterThanOrEqual(Math.min(ride.window * ((groups - 1) / groups), 0.75 * table.length * ((groups - 1) / groups)) - 1e-6)
    expect((groups - 1) * step).toBeLessThan(0.75 * table.length + FORMATIONS[formation].groupGap * groups)
  })
})

describe('level3 flying fish line', () => {
  it('lands on water', () => {
    const { level, table, groundFn, rideFor } = worlds.find((w) => w.level.id === 'level3')!
    const wave = level.enemies.find((w) => w.type === 'flyingFish')!
    const slots = formationSlots('line', wave.count, createRng(7))
    let wet = 0
    let total = 0
    for (const fraction of RIDER_FRACTIONS) {
      const riderIndex = Math.round(fraction * (table.count - 1))
      const placed = placeFormationWave({ table, riderIndex, camera: trackPoint(table, riderIndex), formation: 'line', origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride: rideFor(wave) })
      for (const p of placed) {
        total++
        if (groundFn(p.position.x, p.position.z) < WATER_Y) wet++
      }
    }
    expect(wet / total).toBeGreaterThan(0.95)
  })
})

describe('level3 dragged jellyfish (#2422)', () => {
  it('hang under the sea and off its bed where the fight places them', () => {
    const { level, table, groundFn, rideFor } = worlds.find((w) => w.level.id === 'level3')!
    const under = level.enemies.filter((w) => (w.formationOrigin?.up ?? 0) < 0)
    expect(under.length).toBe(1)
    const [wave] = under
    const riderIndex = indexAhead(table, 0, riddenAt(rideProfile(table, rideModel(level.track, table), RUN_SECONDS), wave.spawnDelay!))
    const placed = placeFormationWave({ table, riderIndex, camera: trackPoint(table, riderIndex), formation: 'column', origin: wave.formationOrigin, type: wave.type, groundFn, slots: formationSlots('column', wave.count, createRng(7)), ride: rideFor(wave) })
    for (const { position: p } of placed) {
      expect(p.y).toBeLessThan(WATER_Y)
      expect(p.y).toBeGreaterThan(groundFn(p.x, p.z))
    }
  })
})

describe('tracksideSlots', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(tracksideSlots(20, 'ground', createRng(1337))).toEqual(tracksideSlots(20, 'ground', createRng(1337)))
    expect(tracksideSlots(20, 'ground', createRng(1337))).not.toEqual(tracksideSlots(20, 'ground', createRng(1338)))
  })

  it.each(['ground', 'water'] as const)('%s: puts slots on both sides, inside the ahead and lateral bands', (surface) => {
    const band = tracksideBand(surface)
    const slots = tracksideSlots(200, surface, createRng(3))
    expect(slots.some((s) => s.side < 0) && slots.some((s) => s.side > 0)).toBe(true)
    for (const s of slots) {
      expect(s.ahead).toBeGreaterThanOrEqual(band.aheadMin)
      expect(s.ahead).toBeLessThanOrEqual(band.aheadMax)
      expect(Math.abs(s.side)).toBeGreaterThanOrEqual(band.sideMin)
      expect(Math.abs(s.side)).toBeLessThanOrEqual(band.sideMax)
    }
    if (band.near) {
      const nearCount = Math.ceil(slots.length * band.near.share)
      for (const s of slots.slice(0, nearCount)) expect(s.ahead).toBeLessThanOrEqual(band.near.max)
      expect(slots.slice(nearCount).some((s) => s.ahead > band.near!.max)).toBe(true)
    }
  })

  it("a wave's spread widens the far side only (#1059)", () => {
    const { sideMin, sideMax } = tracksideBand('ground')
    const sides = tracksideSlots(200, 'ground', createRng(3), 2).map((s) => Math.abs(s.side))
    expect(Math.min(...sides)).toBeGreaterThanOrEqual(sideMin)
    expect(Math.max(...sides)).toBeGreaterThan(sideMax)
    expect(Math.max(...sides)).toBeLessThanOrEqual(2 * sideMax)
  })
})

/** Arc distance before its slot at which a trackside enemy must be in front of the rider. */
const APPROACH = 600

const groundWorlds = tracksideWorlds.filter((w) => w.level.enemies.some((e) => besideTrack(e) && ENEMY_PLACEMENT[e.type].surface === 'ground'))

describe.each(groundWorlds.map((w) => [w.level.id, w] as const))('%s ground trackside spread', (_id, { level, tableFor, rideFor }) => {
  const waves = level.enemies.filter((w) => besideTrack(w) && ENEMY_PLACEMENT[w.type].surface === 'ground')

  it.each(waves.map((w) => [w.type, w] as const))('%s: slots spread evenly along the stretch the rider covers in the window', (_name, wave) => {
    const table = tableFor(wave)
    const band = tracksideBand('ground')
    const ride = rideFor(wave)
    const aheads = tracksideSlots(wave.count, 'ground', createRng(1337))
      .map((s) => tracksideAhead(table, 'ground', s, ride))
      .sort((a, b) => a - b)
    const start = ride.within?.[0] ?? band.aheadMin
    const end = ride.within?.[1] ?? band.aheadMin + Math.min(ride.window, 0.75 * table.length - band.aheadMin)
    const step = (ride.within ? end - start : Math.max(end, band.aheadMax) - start) / wave.count
    expect(aheads[0]).toBeGreaterThanOrEqual(start)
    expect(aheads[0]).toBeLessThanOrEqual(start + step)
    expect(aheads[aheads.length - 1]).toBeGreaterThanOrEqual(end - step)
    expect(aheads[aheads.length - 1]).toBeLessThanOrEqual(0.75 * table.length)
    for (let i = 1; i < aheads.length; i++) expect(aheads[i] - aheads[i - 1]).toBeLessThanOrEqual(2 * step)
  })
})

describe.each(tracksideWorlds.map((w) => [w.level.id, w] as const))('%s trackside waves', (_id, { level, tableFor, groundFn, rideFor, bounds, keepOff }) => {
  const waves = level.enemies.filter(besideTrack)

  it.each(waves.map((w) => [w.type, w] as const))('%s: ahead of the rider along the track, beside the rails, on its surface, outside the near field, in front on the approach', (_name, wave) => {
    const table = tableFor(wave)
    const { surface } = ENEMY_PLACEMENT[wave.type]
    const band = tracksideBand(surface)
    const slots = tracksideSlots(wave.count, surface, createRng(1337))
    const ride = rideFor(wave)
    let inFront = 0
    let total = 0
    for (const fraction of RIDER_FRACTIONS) {
      const riderIndex = Math.round(fraction * (table.count - 1))
      const camera = trackPoint(table, riderIndex)
      const placed = placeTracksideWave({ table, riderIndex, camera, type: wave.type, groundFn, slots, ride, bounds, keepOff })
      expect(placed).toHaveLength(wave.count)
      placed.forEach((p, i) => {
        // Where along the track the slot ended up: the sea search moves a water slot along the band (#356).
        let ahead = tracksideAhead(table, surface, slots[i], ride)
        if (surface === 'water') {
          let lateral = Infinity
          for (let a = band.aheadMin; a <= band.aheadMax; a += 10) {
            const j = indexAhead(table, riderIndex, a)
            const d = Math.hypot(p.x - table.x[j], p.z - table.z[j])
            if (d < lateral) [lateral, ahead] = [d, a]
          }
          expect(lateral).toBeLessThan(band.sideMax + 1)
          // A shark laps a circle through its spot: `sideMin` off every rail of the lap (#922); a jellyfish only off its
          // own stretch's, and may drift nearer another stretch or be pushed out of the near field.
          if (ORBITS[wave.type]) expect(railGap(table, p)).toBeGreaterThan(band.sideMin - 1)
          expect(groundFn(p.x, p.z)).toBeLessThan(WATER_DEPTH)
          expect(p.y).toBe(WATER_Y)
        } else {
          const anchor = indexAhead(table, riderIndex, tracksideAhead(table, surface, slots[i], ride))
          const arc = (table.s[anchor] - table.s[riderIndex] + table.length) % table.length
          expect(arc).toBeGreaterThan((ride.within?.[0] ?? band.aheadMin) - 10)
          expect(arc).toBeLessThan((ride.within?.[1] ?? Math.max(band.aheadMax, band.aheadMin + ride.window)) + 10)
          const lateral = Math.hypot(p.x - table.x[anchor], p.z - table.z[anchor])
          if (lateral > band.sideMax + 1) {
            // A blind approach's spot, out along its look (#494): never inside an interior, off every rail, and off every
            // landmark by as far as the enemy wanders from it (#708: the scorpion's scuttle loop).
            expect(bounds).toBeUndefined()
            expect(railGap(table, p)).toBeGreaterThan(band.sideMin - 1)
            expect(clearOfKeepOff(p, keepOff, ENEMY_PLACEMENT[wave.type].roam ?? 0)).toBe(true)
          } else {
            expect(lateral).toBeGreaterThan(band.sideMin - 1)
          }
          expect(p.y).toBeGreaterThan(groundFn(p.x, p.z))
        }
        expect(dist(p, camera)).toBeGreaterThanOrEqual(NEAR_FIELD - 1e-6)
        const near = indexAhead(table, riderIndex, ahead - APPROACH)
        const nearPoint = trackPoint(table, near)
        const forward = trackTangent(table, near)
        total++
        if ((p.x - nearPoint.x) * forward.x + (p.z - nearPoint.z) * forward.z > 0) inFront++
      })
    }
    expect(inFront / total).toBeGreaterThan(IN_FRONT_SHARE)
  })
})

describe('level6: dust hung on the look (#2416)', () => {
  const { level, table, groundFn, rideFor, bounds } = world(shippedLevels().find((l) => l.id === 'level6')!)
  const rows = level.enemies.filter((w) => w.formationOrigin?.onLook)
  const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)

  it('takes no window from the waves round it', () => {
    const rest = level.enemies.filter((w) => !rows.includes(w))
    const { trackScale } = getTrackDimensions(level.track)
    const alone = rideAheadOfWaves(table, rideModel(level.track, table), rest, level.boss!.at, trackScale)
    expect(rest.map((w) => rideFor(w).window)).toEqual(alone.map((r) => r.window))
  })

  it.each(rows.map((w) => [w.spawnDelay!, w] as const))('the row at %s s hangs in the hall, clear of the rails and in the narrowest view', (at, wave) => {
    const ride = rideFor(wave)
    // The spawner may place it up to a frame or two after its second.
    for (const late of [0, 1]) {
      const riderIndex = indexAhead(table, 0, profile[at * 10 + late])
      const slots = formationSlots('line', wave.count, createRng(1337), wave.formationSpread)
      const placed = placeFormationWave({ table, riderIndex, camera: trackPoint(table, riderIndex), formation: 'line', origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride, bounds })
      const looks = Array.from({ length: 16 }, (_, i) => riderFrame(table, indexAhead(table, riderIndex, ride.riddenAfter!(1.2 + i / 10)), ride.trackScale))
      expect(placed.every((p) => p.floor)).toBe(true)
      expect(placed.every(({ position }) => insideBounds(position, bounds!))).toBe(true)
      const toRails = Math.min(...placed.map(({ position }) => dist(position, trackPoint(table, nearestIndex(table, position)))))
      expect(toRails).toBeGreaterThan((ENEMY_SILHOUETTE[wave.type] / 2) * (wave.scale ?? 1))
      expect(looks.some((look) => placed.some(({ position }) => inRiderFrame(look, position, maxReadableDistance(wave.type) * (wave.scale ?? 1))))).toBe(true)
    }
  })
})

describe("level5: the lake's embers round the turntable (#2495)", () => {
  const { level, table: rails, groundFn, rideFor, trackScale } = world(shippedLevels().find((l) => l.id === 'level5')!)
  const table = withBackwards(rails, level.track.mechanics)
  const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)
  const riderAt = (second: number) => indexAhead(table, 0, riddenAt(profile, second))
  const rings = level.enemies.filter((w) => w.releasedBy === TITAN_THROWS.heave && w.spawnDelay! < level.boss!.at).map((wave) => {
    const riderIndex = riderAt(wave.spawnDelay!)
    const slots = formationSlots('ring', wave.count, createRng(1337), wave.formationSpread)
    return placeFormationWave({ table, riderIndex, camera: trackPoint(table, riderIndex), formation: 'ring', origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride: rideFor(wave) }).map((p) => p.position)
  })
  const [behind, sweep, right, middle] = rings

  it('four rings: over the track ridden, one the turn sweeps past and two where the car ends up facing', () => {
    expect(rings).toHaveLength(4)
  })

  it('the swept ring stands beside the car, in neither the view it turns from nor the one it turns to (#2909)', () => {
    for (const second of [39, 40]) {
      const look = riderFrame(table, riderAt(second), trackScale)
      for (const p of sweep) {
        const off = { x: p.x - look.eye.x, z: p.z - look.eye.z }
        const ahead = (off.x * look.dir.x + off.z * look.dir.z) / (Math.hypot(off.x, off.z) * Math.hypot(look.dir.x, look.dir.z))
        expect(Math.abs(ahead), `${second} s`).toBeLessThan(0.5)
      }
    }
  })

  it('each ring but that one has a member in the narrowest view from the last one landing to 41 s', () => {
    const landed = 39 + ENTRY_SECONDS_MAX + TITAN_THROWS.quick
    expect(landed).toBeLessThan(41)
    for (let second = landed; second <= 41; second += 0.1) {
      const look = riderFrame(table, riderAt(second), trackScale)
      for (const ring of [behind, right, middle]) expect(ring.some((p) => inRiderFrame(look, p, maxReadableDistance('emberWisp'))), `${second.toFixed(1)} s`).toBe(true)
    }
  })

  it('no ring lands on another', () => {
    const centres = rings.map((ring) => ring.reduce((c, p) => ({ x: c.x + p.x / ring.length, y: 0, z: c.z + p.z / ring.length }), { x: 0, y: 0, z: 0 }))
    centres.forEach((c, i) => centres.slice(i + 1).forEach((other) => expect(dist(c, other)).toBeGreaterThan(200)))
  })
})

describe('level6: inside the hall', () => {
  const hall = BIOMES.gym.bounds!

  it('the gym has bounds, the hall inset by 40 units', () => {
    expect(world(shippedLevels().find((l) => l.id === 'level6')!).bounds).toBe(hall)
    expect([hall.minX, hall.maxX, hall.minZ, hall.maxZ]).toEqual([-1880, 1880, -920, 920])
  })
})

describe('level10: the cave shell', () => {
  const shell = BIOMES.mine.bounds!.shell!

  it('pulls a point in the rock (the hall box\'s corner, over the roof) back inside, and leaves an inside point alone', () => {
    const b = BIOMES.mine.bounds!
    for (const p of [{ x: b.minX, y: 100, z: b.minZ }, { x: b.maxX, y: b.maxY, z: b.maxZ }, { x: 0, y: 5000, z: 0 }]) {
      expect(shell.inside(p.x, p.y, p.z)).toBe(false)
      shell.pullIn(p)
      expect(shell.inside(p.x, p.y, p.z)).toBe(true)
    }
    const mid = { x: 0, y: 300, z: 0 }
    shell.pullIn(mid)
    expect(mid).toEqual({ x: 0, y: 300, z: 0 })
  })
})

describe.each([['level6', 700], ['level10', 1500]] as const)('%s: inside the hall', (id, minPlacements) => {
  const w = world(shippedLevels().find((l) => l.id === id)!)
  const { level, table, groundFn, rideFor, bounds } = w
  const hall = bounds!

  it('every ground and air placement, entry starts included, lies inside the hall (#546, #1268: the mine\'s rock shell)', () => {
    const outside: string[] = []
    let placements = 0
    const check = (what: string, p: Vec3) => {
      placements++
      if (!insideBounds(p, hall)) outside.push(`${what} (${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)})`)
    }
    for (const wave of level.enemies.filter((e) => besideTrack(e) || choreographed(e.formation))) {
      const ride = rideFor(wave)
      for (const fraction of RIDER_FRACTIONS) {
        const riderIndex = Math.round(fraction * (table.count - 1))
        const camera = trackPoint(table, riderIndex)
        if (choreographed(wave.formation)) {
          const slots = formationSlots(wave.formation, wave.count, createRng(1337))
          for (const p of placeFormationWave({ table, riderIndex, camera, formation: wave.formation, origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride, bounds })) {
            check(`${wave.type} at ${fraction}`, p.position)
            check(`${wave.type} entry at ${fraction}`, p.from)
          }
        } else {
          const slots = tracksideSlots(wave.count, ENEMY_PLACEMENT[wave.type].surface, createRng(1337))
          for (const p of placeTracksideWave({ table, riderIndex, camera, type: wave.type, groundFn, slots, ride, bounds })) check(`${wave.type} at ${fraction}`, p)
        }
      }
    }
    expect(placements).toBeGreaterThan(minPlacements)
    expect(outside).toEqual([])
  })
})

describe.each(shippedLevels().filter((l) => l.enemies.some((w) => w.route)).map(world).map((w) => [w.level.id, w] as const))(
  '%s hard-route waves (#720)',
  (_id, { level, table, tableFor, rideFor }) => {
    const junction = level.track.mechanics?.find((m) => m.kind === 'junction')
    const hard = tableFor({ type: 'rat', count: 0, route: 'hard' })
    const route = { table: hard, signT: 0, mergeT: junction?.to ?? 0 }
    const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)

    it.each(level.enemies.filter((w) => w.route).map((w) => [w.type, w] as const))(
      '%s: arriving any time from its second until the car reaches the switch sign, it lines the branch and nothing past the merge',
      (_name, wave) => {
        expect(junction).toBeDefined()
        const { surface } = ENEMY_PLACEMENT[wave.type]
        const slots = tracksideSlots(wave.count, surface, createRng(1337))
        const signT = hardRouteFor(createTrackCurve(level.track), level.track.mechanics)!.signT
        let arrivals = 0
        let off = 0
        for (let second = wave.spawnDelay!; ; second += 0.1) {
          const t = tAtLoopDistance(table, riddenAt(profile, second))
          if (t >= signT) break
          arrivals++
          const riderIndex = indexAtT(hard, t)
          const ride = rideToMerge(route, riderIndex, rideFor(wave))
          for (const slot of slots) {
            const at = hard.t[indexAhead(hard, riderIndex, tracksideAhead(hard, surface, slot, ride))]
            if (at < junction!.from || at > junction!.to) off++
          }
        }
        // It can still arrive for a second or more: the switch takes a shot until the car reaches the sign.
        expect(arrivals).toBeGreaterThanOrEqual(10)
        expect(off).toBe(0)
      },
    )
  },
)

describe('clampToBounds', () => {
  const b = { minX: -10, maxX: 10, minZ: -5, maxZ: 5, maxY: 20 }
  it('holds a point inside the walls and under the roof, and leaves one inside alone', () => {
    expect(clampToBounds({ x: 30, y: 50, z: -9 }, b)).toEqual({ x: 10, y: 20, z: -5 })
    expect(clampToBounds({ x: 1, y: 2, z: 3 }, b)).toEqual({ x: 1, y: 2, z: 3 })
    expect(clampToBounds({ x: 30, y: 50, z: -9 }, undefined)).toEqual({ x: 30, y: 50, z: -9 })
  })
})

describe('level3 shark orbits (#356, #922)', () => {
  const { level, table, groundFn, rideFor, keepOff, bounds } = worlds.find((w) => w.level.id === 'level3')!
  // Its shark lines, alternating sides of the glass tunnel (#1186), each placed where the rider is when it arrives.
  const sharkWaves = level.enemies.filter((w) => w.type === 'shark')
  const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)
  const band = ORBITS.shark!
  const index = buildTrackIndex(table)

  it('the ocean keeps its sea stacks and rocks off', () => {
    expect(keepOff.length).toBeGreaterThan(10)
  })

  it('every circle stays clear of the rails, out of the stacks and rocks, and over open water', () => {
    const bad: string[] = []
    for (const wave of sharkWaves) {
      const riderIndex = indexAhead(table, 0, riddenAt(profile, wave.spawnDelay!))
      const camera = trackPoint(table, riderIndex)
      for (const seed of [1337, 1, 2, 3, 4, 5]) {
        const slots = formationSlots('line', wave.count, createRng(seed))
        const placed = placeFormationWave({ table, riderIndex, camera, formation: 'line', origin: wave.formationOrigin, type: wave.type, groundFn, slots, ride: rideFor(wave), bounds })
        placed.forEach(({ position: p }, i) => {
          const orbit = placeOrbit(p, band, { index, keepOff, groundFn }, createRng(seed * 977 + i))
          expect(orbit.radius).toBeGreaterThanOrEqual(band.tight)
          expect(orbit.radius).toBeLessThanOrEqual(band.radiusMax)
          // Finer than the placement samples it.
          for (let k = 0; k < 96; k++) {
            const q = orbitPoint(p, orbit, (k / 96) * Math.PI * 2)
            const why = index.near(q.x, q.z, band.clearance - 2) ? 'rails'
              : !clearOfKeepOff({ x: q.x, y: 0, z: q.z }, keepOff, -2) ? 'stack'
                : groundFn(q.x, q.z) >= WATER_DEPTH + 1 ? 'shore' : null
            if (why) {
              bad.push(`seed ${seed} wave at ${wave.spawnDelay} s shark ${i}: ${why}`)
              break
            }
          }
        })
      }
    }
    expect(bad).toEqual([])
  })
})

describe('entryPoint', () => {
  const from = { x: 0, y: -50, z: 0 }
  const to = { x: 100, y: 200, z: 0 }

  it('runs from the start to the slot, past halfway at half time (ease-out)', () => {
    const out = { x: 0, y: 0, z: 0 }
    expect(entryPoint(out, from, to, 0, 0)).toEqual(from)
    expect(entryPoint(out, from, to, 1, 0)).toEqual(to)
    entryPoint(out, from, to, 0.5, 0)
    expect(out.x).toBeGreaterThan(50)
    expect(out.x).toBeLessThan(100)
  })

  it('unwinds a spiral around the start and still lands on the slot', () => {
    const out = { x: 0, y: 0, z: 0 }
    entryPoint(out, from, to, 1, Math.PI * 3)
    expect(out.x).toBeCloseTo(to.x)
    expect(out.z).toBeCloseTo(to.z)
    entryPoint(out, from, to, 0.3, Math.PI * 3)
    expect(Math.abs(out.z)).toBeGreaterThan(1)
  })
})

describe('outsideNearField', () => {
  it('pushes a point straight out to the near field and leaves far points alone', () => {
    const cam = { x: 10, y: 0, z: 0 }
    const far = { x: 100, y: 0, z: 0 }
    expect(outsideNearField(far, cam)).toBe(far)
    const p = outsideNearField({ x: 20, y: 0, z: 0 }, cam)
    expect(p).toEqual({ x: 10 + NEAR_FIELD, y: 0, z: 0 })
    expect(dist(outsideNearField(cam, cam), cam)).toBeCloseTo(NEAR_FIELD)
  })
})

describe('placeWallSwarm (#516)', () => {
  const { table, trackScale } = world(shippedLevels()[0])
  const view = riderFrame(table, 0, trackScale)
  const f = { x: view.dir.x / Math.hypot(view.dir.x, view.dir.z), y: 0, z: view.dir.z / Math.hypot(view.dir.x, view.dir.z) }
  /** A 240 x 200 wall `ahead` along the rider's look, facing back down it at the eye. */
  const wallAt = (id: string, ahead: number): WallSurface => {
    const right = { x: -f.z, y: 0, z: f.x }
    const c = { x: view.eye.x + f.x * ahead, y: view.eye.y, z: view.eye.z + f.z * ahead }
    return { id, origin: { x: c.x - right.x * 120, y: c.y - 80, z: c.z - right.z * 120 }, right, up: { x: 0, y: 1, z: 0 }, width: 240, height: 200 }
  }
  const slots = swarmSlots(14, createRng(5))

  it('clusters a swarm round its centre, wider for more', () => {
    const extent = (n: number) => Math.max(...swarmSlots(n, createRng(2)).map((s) => Math.hypot(s.du, s.dv)))
    for (const s of slots) expect(Math.hypot(s.du, s.dv)).toBeLessThanOrEqual(SWARM_SPACING * Math.sqrt(14))
    expect(extent(30)).toBeGreaterThan(extent(6))
  })

  it('puts the whole swarm on the wall in front of the rider, never the one behind', () => {
    const placed = placeWallSwarm({ table, riderIndex: 0, type: 'lanternfly', walls: [wallAt('behind', -400), wallAt('ahead', 400)], slots, ride: STILL })
    expect(new Set(placed.map((p) => p.wall.id))).toEqual(new Set(['ahead']))
    for (const p of placed) {
      expect(p.u >= HOP.margin && p.u <= 240 - HOP.margin && p.v >= HOP.margin && p.v <= 200 - HOP.margin).toBe(true)
      expect(inRiderFrame(view, wallPoint(p.wall, p.u, p.v, 0, { x: 0, y: 0, z: 0 }), maxReadableDistance('lanternfly'))).toBe(true)
    }
    expect(placed.map((p) => p.seed)).toEqual(slots.map((s) => s.seed))
  })

  it("splits level 6's lanternflies (#768) into groups along the ride: the cave's walls, the Starr seen out of the cave, up Alaska beside the climbing car, the last ones on the walls seen from the Shield's top and its drop", () => {
    const { level, table: gym, rideFor } = world(shippedLevels().find((l) => l.id === 'level6')!)
    const wave = level.enemies.find((w) => w.waveLabel === 'Lanternflies!')!
    const profile = rideProfile(gym, rideModel(level.track, gym), RUN_SECONDS)
    const riderIndex = indexAhead(gym, 0, profile[wave.spawnDelay! * 10])
    const swarm = swarmSlots(wave.count, createRng(3))
    const ride = rideFor(wave)
    const placed = placeWallSwarm({ table: gym, riderIndex, type: wave.type, walls: level.walls!, slots: swarm, ride })
    const walls = placed.map((p) => p.wall.id)
    // At 16 s (#1187) the first group lands on the cave's walls face-on (#2141), the next on the Starr the car looks at on its
    // way out of the cave, then on Alaska.
    expect(walls[0]).toMatch(/^b-training/)
    expect(walls).toContain('w-starr-right')
    expect(walls.find((w) => !w.startsWith('b-training') && w !== 'w-starr-right')).toMatch(/alaska/)
    expect(walls[walls.length - 1]).not.toMatch(/alaska/)
    // The crest (#948): over Alaska's top no wall is in frame, so a group lands on the roof the rider looks up into.
    expect(walls).toContain('roof-alaska')
    // Every lanternfly is on the rider's screen at some point of the wave's window or the late groups' seconds after it, as the
    // ride's profile rides it, judged in the rails' frame.
    const frames = Array.from({ length: 41 }, (_, j) =>
      riderFrame(gym, indexAhead(gym, riderIndex, ride.riddenAfter!(((ride.seconds! + 7) * j) / 40)), ride.trackScale))
    const reach = maxReadableDistance(wave.type)
    const unseen = placed.filter((p) => !frames.some((fr) => inRiderFrame(fr, wallPoint(p.wall, p.u, p.v, 0, { x: 0, y: 0, z: 0 }), reach)))
    expect(unseen.map((p) => p.wall.id)).toEqual([])
  })

  it("lands level 6's first lanternflies' first group (#1187) on the cave's back wall, face-on and in frame as the car rides into the cave (#2141)", () => {
    const { level, table: gym, rideFor } = world(shippedLevels().find((l) => l.id === 'level6')!)
    const wave = level.enemies.find((w) => w.type === 'lanternfly')!
    expect(wave.waveLabel).toBeUndefined()
    const profile = rideProfile(gym, rideModel(level.track, gym), RUN_SECONDS)
    const riderIndex = indexAhead(gym, 0, profile[wave.spawnDelay! * 10])
    const ride = rideFor(wave)
    const placed = placeWallSwarm({ table: gym, riderIndex, type: wave.type, walls: level.walls!, slots: swarmSlots(wave.count, createRng(3)), ride })
    const first = placed.filter((p) => !p.after)
    expect(new Set(first.map((p) => p.wall.id))).toEqual(new Set(['b-training']))
    const frame = riderFrame(gym, indexAhead(gym, riderIndex, ride.riddenAfter!(0.5)), ride.trackScale)
    for (const p of first) expect(inRiderFrame(frame, wallPoint(p.wall, p.u, p.v, 0, { x: 0, y: 0, z: 0 }), maxReadableDistance(wave.type))).toBe(true)
  })

  it('lands level 6\'s lanternflies group by group through the wave (#928), not all at its tell', () => {
    const { level, table: gym, rideFor } = world(shippedLevels().find((l) => l.id === 'level6')!)
    const wave = level.enemies.find((w) => w.waveLabel === 'Lanternflies!')!
    const ride = rideFor(wave)
    const placed = placeWallSwarm({ table: gym, riderIndex: 0, type: wave.type, walls: level.walls!, slots: swarmSlots(wave.count, createRng(3)), ride })
    const arrivals = [...new Set(placed.map((p) => p.after ?? 0))]
    expect(arrivals[0]).toBe(0)
    expect(arrivals.length).toBeGreaterThanOrEqual(5)
    for (let g = 1; g < arrivals.length; g++) expect(arrivals[g]).toBeGreaterThan(arrivals[g - 1])
    // The last ones land after the wave's window closes, for the stretch after it: the Shield's top and the fall (#957).
    expect(arrivals[arrivals.length - 1]).toBeGreaterThan(ride.seconds! + 6)
    expect(arrivals[arrivals.length - 1]).toBeLessThan(ride.seconds! + 8)
    // Each group lands in the rider's frame: some member of it is on screen within a second of its landing (#949).
    const riderIndex = indexAhead(gym, 0, rideProfile(gym, rideModel(level.track, gym), RUN_SECONDS)[wave.spawnDelay! * 10])
    const atRider = placeWallSwarm({ table: gym, riderIndex, type: wave.type, walls: level.walls!, slots: swarmSlots(wave.count, createRng(3)), ride })
    const reach = maxReadableDistance(wave.type)
    const landedOutOfView = [...new Set(atRider.map((p) => p.after ?? 0))].filter((after) => {
      const group = atRider.filter((p) => (p.after ?? 0) === after).map((p) => wallPoint(p.wall, p.u, p.v, 0, { x: 0, y: 0, z: 0 }))
      const seen = [0, 0.25, 0.5, 0.75, 1].some((dt) => {
        const frame = riderFrame(gym, indexAhead(gym, riderIndex, ride.riddenAfter!(after + dt)), ride.trackScale)
        return group.some((p) => inRiderFrame(frame, p, reach))
      })
      return !seen
    })
    expect(landedOutOfView).toEqual([])
    // Off a level (no window), a swarm comes at once.
    expect(placeWallSwarm({ table, riderIndex: 0, type: 'lanternfly', walls: [wallAt('ahead', 400)], slots, ride: STILL }).every((p) => !p.after)).toBe(true)
  })

  it("lands level 6's lanternflies' lead groups whole (#2127): the scouts at once, the swarm's first two six strong before the rest come three or four at a time", () => {
    const { level, table: gym, rideFor } = world(shippedLevels().find((l) => l.id === 'level6')!)
    const [scouts, swarm] = level.enemies.filter((w) => w.type === 'lanternfly')
    expect(swarm.waveLabel).toBe('Lanternflies!')
    const sizes = (wave: EnemyWave) => {
      const placed = placeWallSwarm({ table: gym, riderIndex: 0, type: wave.type, walls: level.walls!, slots: swarmSlots(wave.count, createRng(3)), ride: rideFor(wave), lead: wave.swarmLead })
      const by = new Map<number, number>()
      for (const p of placed) by.set(p.after ?? 0, (by.get(p.after ?? 0) ?? 0) + 1)
      return [...by.values()]
    }
    const scoutSizes = sizes(scouts)
    expect(scoutSizes[0]).toBe(scouts.swarmLead![0])
    const swarmSizes = sizes(swarm)
    expect([swarmSizes[0], swarmSizes[0] + swarmSizes[1]]).toEqual(swarm.swarmLead)
    for (const n of swarmSizes.slice(2)) expect(n === 3 || n === 4).toBe(true)
    expect(swarmSizes.reduce((a, b) => a + b, 0)).toBe(swarm.count)
    // Without a lead the members split evenly, as before.
    const even = placeWallSwarm({ table: gym, riderIndex: 0, type: swarm.type, walls: level.walls!, slots: swarmSlots(swarm.count, createRng(3)), ride: rideFor(swarm) })
    expect(new Set(even.map((p) => p.after ?? 0)).size).toBe(12)
  })

  it("keeps a swarm seen from a dark section on its walls (#1238): level 8's passage spiders, not a ruin past the temple's stone", () => {
    const { level, table: jungle, rideFor } = world(shippedLevels().find((l) => l.id === 'level8')!)
    const profile = rideProfile(jungle, rideModel(level.track, jungle), RUN_SECONDS)
    const [dark] = level.track.darkSections!
    const passageWaves = level.enemies.filter((w) => {
      const i = indexAhead(jungle, 0, profile[Math.round(w.spawnDelay! * 10)])
      return w.type === 'templeSpider' && jungle.t[i] >= dark.from - 0.02 && jungle.t[i] <= dark.to
    })
    // One a second, 21–24 s (#1183: the 25 s one gave way to a V at the curtain).
    expect(passageWaves.length).toBeGreaterThanOrEqual(4)
    const walls = new Set<string>()
    for (const wave of passageWaves) {
      const riderIndex = indexAhead(jungle, 0, profile[Math.round(wave.spawnDelay! * 10)])
      const spiders = swarmSlots(wave.count, createRng(3), wave.formationSpread)
      const placed = placeWallSwarm({ table: jungle, riderIndex, type: wave.type, walls: level.walls!, slots: spiders, ride: rideFor(wave), darkSections: level.track.darkSections })
      for (const p of placed) walls.add(p.wall.id)
      expect(new Set(placed.map((p) => p.wall.id)).size).toBe(Math.min(2, wave.count))
      // Without its dark sections the swarm takes a wall outside, the one it would see through stone.
      expect(placeWallSwarm({ table: jungle, riderIndex, type: wave.type, walls: level.walls!, slots: spiders, ride: rideFor(wave) }).some((p) => !p.wall.dark)).toBe(true)
    }
    expect(walls).toEqual(new Set(['passage-l', 'passage-r']))
  })

  it('needs the level to have walls', () => {
    expect(() => placeWallSwarm({ table, riderIndex: 0, type: 'lanternfly', walls: [], slots, ride: STILL })).toThrow(/walls/)
  })

  it('never stands bystander climbers on a perch (#948), even the one in front of the rider', () => {
    const walls = [wallAt('behind', -400), { ...wallAt('ahead', 400), perch: true }]
    const placed = placeWallClimbers({ table, riderIndex: 0, type: 'climber', walls, slots: bystanderSlots(3, createRng(9)), ride: STILL })
    expect(new Set(placed.map((p) => p.wall.id))).toEqual(new Set(['behind']))
    // A swarm lands on it.
    expect(new Set(placeWallSwarm({ table, riderIndex: 0, type: 'lanternfly', walls, slots, ride: STILL }).map((p) => p.wall.id))).toEqual(new Set(['ahead']))
  })

  it('stands the climbers of a wave of floor pests on the wall nearest them (#1391), not the one the rider sees most', () => {
    const walls = [wallAt('behind', -400), wallAt('ahead', 400)]
    const near = wallPoint(walls[0], 120, 0, 0, { x: 0, y: 0, z: 0 })
    const placed = placeWallClimbers({ table, riderIndex: 0, type: 'climber', walls, slots: bystanderSlots(3, createRng(9)), ride: STILL, near })
    expect(new Set(placed.map((p) => p.wall.id))).toEqual(new Set(['behind']))
  })

  it('stands the climbers of a wave of wall pests on the wall their first group lands on, just below it (#1391)', () => {
    const walls = [wallAt('behind', -400), wallAt('ahead', 400)]
    const landed = [
      { wall: walls[0], u: 100, v: 40, seed: 1 },
      { wall: walls[0], u: 140, v: 60, seed: 2 },
      { wall: walls[1], u: 60, v: 20, seed: 3 },
      { wall: walls[1], u: 60, v: 20, seed: 4, after: 2 },
      { wall: walls[1], u: 60, v: 20, seed: 5, after: 2 },
    ]
    const beside = firstLanding(landed)!
    expect([beside.wall.id, beside.u, beside.v]).toEqual(['behind', 120, 50])
    expect(firstLanding([])).toBeUndefined()
    const placed = placeWallClimbers({ table, riderIndex: 0, type: 'climber', walls, slots: bystanderSlots(3, createRng(9)), ride: STILL, beside })
    for (const p of placed) {
      expect(p.wall.id).toBe('behind')
      expect(p.v >= 50 - BESIDE_DROP * 200 && p.v <= 50 - BESIDE_DROP * 200 + WALL_START_SPREAD * 200).toBe(true)
    }
    // Never on a perch: the wall the rider sees, where the rider sees it, not at its foot (level 6's roof, 24 s).
    const perch = { ...walls[0], perch: true }
    const off = placeWallClimbers({ table, riderIndex: 0, type: 'climber', walls: [perch, walls[1]], slots: bystanderSlots(3, createRng(9)), ride: STILL, beside: { ...beside, wall: perch } })
    const spot = placeWallSwarm({ table, riderIndex: 0, type: 'climber', walls: [walls[1]], slots: [{ du: 0, dv: 0, seed: 0 }], ride: STILL })[0]
    expect(spot.v).toBeGreaterThan(BESIDE_DROP * 200)
    for (const p of off) {
      expect(p.wall.id).toBe('ahead')
      expect(inRiderFrame(view, wallPoint(p.wall, p.u, p.v, 0, { x: 0, y: 0, z: 0 }), maxReadableDistance('climber'))).toBe(true)
      expect(p.v).toBeGreaterThan(WALL_START_SPREAD * 200)
    }
  })

  it('stands bystander climbers (#518) in a row at the foot of the wall in front of the rider', () => {
    const walls = [wallAt('behind', -400), wallAt('ahead', 400)]
    const climbers = bystanderSlots(4, createRng(9))
    const placed = placeWallClimbers({ table, riderIndex: 0, type: 'climber', walls, slots: climbers, ride: STILL })
    expect(new Set(placed.map((p) => p.wall.id))).toEqual(new Set(['ahead']))
    const us = placed.map((p) => p.u)
    for (const p of placed) {
      expect(p.u >= CLIMB.margin && p.u <= 240 - CLIMB.margin && p.v >= 0 && p.v <= WALL_START_SPREAD * 200).toBe(true)
      expect(inRiderFrame(view, wallPoint(p.wall, p.u, p.v, 0, { x: 0, y: 0, z: 0 }), maxReadableDistance('climber'))).toBe(true)
    }
    // Squeezed onto a 240-wide wall, still apart: each nudge is at most a quarter of the spacing either way.
    for (let i = 1; i < us.length; i++) expect(us[i] - us[i - 1]).toBeGreaterThan(((240 - 2 * CLIMB.margin) / 4) * 0.5 - 1e-9)
    expect(placed.map((p) => p.seed)).toEqual(climbers.map((s) => s.seed))
  })
})

describe('level2: the opening climb (#494)', () => {
  const { level, table, groundFn, rideFor, trackScale, keepOff } = world(shippedLevels().find((l) => l.id === 'level2')!)
  const opening = level.enemies.filter((w) => (w.spawnDelay ?? 0) <= 12)
  const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)
  // The rig's frustum on the smoke's 1280×720 screen (80° vertical), looking where `trackView` does.
  const tanV = Math.tan((REFERENCE_FOV_DEG / 2) * (Math.PI / 180))
  const tanH = tanV * (1280 / 720)

  it('the scorpions\' two packs and the crest\'s crow V (seed 1337): at least 3 in the rig\'s view every second from 1 s to 12 s', () => {
    const placed = opening.flatMap((wave) => {
      const riderIndex = indexAhead(table, 0, profile[Math.round((wave.spawnDelay ?? 0) * 10)])
      const camera = trackView(table, riderIndex, trackScale).eye
      const ride = rideFor(wave)
      const spots: Vec3[] = wave.formation && wave.formation !== 'scatter'
        ? placeFormationWave({
          table, riderIndex, camera, formation: wave.formation, origin: wave.formationOrigin, type: wave.type, groundFn,
          slots: formationSlots(wave.formation, wave.count, createRng(1337)), ride,
        }).map((p) => p.position)
        : placeTracksideWave({
          table, riderIndex, camera, type: wave.type, groundFn, slots: tracksideSlots(wave.count, 'ground', createRng(1337)), ride, keepOff,
        })
      return spots.map((p) => ({ ...p, from: wave.spawnDelay ?? 0 }))
    })
    const seen: number[] = []
    for (let t = 1; t <= 12; t++) {
      const { eye, dir } = trackView(table, indexAhead(table, 0, profile[t * 10]), trackScale)
      // The camera's right (look × world up) and up (right × look), unit.
      const rl = Math.hypot(dir.x, dir.z)
      const right = { x: -dir.z, y: 0, z: dir.x }
      const up = { x: (-dir.x * dir.y) / rl, y: rl, z: (-dir.z * dir.y) / rl }
      seen.push(placed.filter((p) => {
        if (p.from > t) return false
        const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z }
        const depth = d.x * dir.x + d.y * dir.y + d.z * dir.z
        const across = (d.x * right.x + d.z * right.z) / rl
        const high = d.x * up.x + d.y * up.y + d.z * up.z
        return depth > 0 && Math.abs(across) <= tanH * depth && Math.abs(high) <= tanV * depth
      }).length)
    }
    expect(Math.min(...seen), seen.join(',')).toBeGreaterThanOrEqual(3)
  })
})

describe.each(shippedLevels().map(world).map((w) => [w.level.id, w] as const))('%s: the waves live at GO (#2297)', (_id, { level, table, groundFn, rideFor, trackScale, bounds, keepOff }) => {
  const live = level.enemies.filter((w) => (w.spawnDelay ?? 0) === 0)
  const camera = trackPoint(table, 0)
  const spots = (seed: number) => live.flatMap((wave) => {
    const ride = rideFor(wave)
    const at = { table, riderIndex: 0, camera, type: wave.type, groundFn, ride, bounds }
    const placed: Vec3[] = choreographed(wave.formation)
      ? placeFormationWave({ ...at, formation: wave.formation, origin: wave.formationOrigin, slots: formationSlots(wave.formation, wave.count, createRng(seed), wave.formationSpread) }).map((p) => p.position)
      : placeTracksideWave({ ...at, keepOff, slots: tracksideSlots(wave.count, ENEMY_PLACEMENT[wave.type].surface, createRng(seed), wave.formationSpread) })
    return placed.map((p) => ({ p, reach: maxReadableDistance(wave.type) }))
  })

  it('wait at their spots with no fly-in; only later waves fly in', () => {
    for (const wave of level.enemies) expect(!!rideFor(wave).inPlace).toBe(live.includes(wave))
    for (const wave of live) expect(rideFor(wave).entry).toBe(0)
  })

  it('at least two stand in the view from the platform, and none near the station', () => {
    const view = riderFrame(table, 0, trackScale)
    for (let seed = 1337; seed < 1357; seed++) {
      const placed = spots(seed)
      expect(placed.filter(({ p, reach }) => inRiderFrame(view, p, reach)).length, `seed ${seed}`).toBeGreaterThanOrEqual(2)
      expect(Math.min(...placed.map(({ p }) => dist(p, view.eye))), `seed ${seed}`).toBeGreaterThan(STATION_CLEAR)
    }
  })
})

describe('trackView on a rolling track (#715)', () => {
  it("looks where the seat looks through the demo's loop and rolls", () => {
    const ride = buildDemoRide()
    const table = buildArcTable(ride.curve)
    const pose = createSeatPose()
    for (const kind of ['verticalLoop', 'zeroGRoll', 'heartlineRoll', 'corkscrew'] as const) {
      let worst = 1
      for (let k = 1; k < 20; k++) {
        const t = markerT(ride, kind, k / 20)
        seatPose(ride.curve, table, t, 1, DEMO_EYE, pose)
        const { dir } = trackView(table, indexAtT(table, t), 1)
        worst = Math.min(worst, dir.x * pose.look.x + dir.y * pose.look.y + dir.z * pose.look.z)
      }
      expect(worst, kind).toBeGreaterThan(Math.cos(Math.PI / 180))
    }
  })
})

/** A long loop whose backwards stretch is a 2 km straight, so a group's anchor lands on the track ridden rather than the fallback. */
function longBackwardsRide() {
  const b = new RideBuilder({ x: 0, y: 70, z: 0, eyeHeight: DEMO_EYE })
  b.straight(1500)
  const m = backwards(b, () => b.straight(2000), { speed: MECHANICS_SPEEDS.backwards })
  b.straight(500)
  bankedTurn(b, { angle: Math.PI, radius: 300 })
  b.straight(4000)
  bankedTurn(b, { angle: Math.PI, radius: 300 })
  const curve = createSplineCurve(b.points)
  return { curve, mechanics: placeMechanics(curve, [m]) }
}

describe.each([
  ['mechanicsRide', buildMechanicsRide()],
  ['a long backwards straight', longBackwardsRide()],
] as const)('formation waves on a backwards stretch (#716): %s', (_name, ride) => {
  const table = withBackwards(buildArcTable(ride.curve), ride.mechanics)
  const back = ride.mechanics.find((m) => m.kind === 'backwards')!
  const pose = createSeatPose()
  const look = (index: number) => seatPose(ride.curve, table, table.t[index], 1, DEMO_EYE, pose, ride.mechanics)
  const speed = MECHANICS_SPEEDS.backwards
  const ahead: RideAhead = { entry: speed * ENTRY_SECONDS_MAX, window: RIDE_PACE_SLACK * speed * 12, trackScale: 1 }
  // Where the rider is once the wave has flown in, from the first turntable to the second.
  const landings = Array.from({ length: 12 }, (_, k) => indexAtT(table, back.from + ((back.to - back.from) * (k + 0.5)) / 12))

  it('a track without one keeps its table', () => {
    const plain = buildArcTable(ride.curve)
    expect(withBackwards(plain, undefined)).toBe(plain)
    expect(withBackwards(plain, ride.mechanics.filter((m) => m.kind !== 'backwards'))).toBe(plain)
  })

  it('trackView looks where the seat looks, back down the track, between the turntables', () => {
    let worst = 1
    for (const index of landings) {
      expect(facingBack(table, index)).toBe(true)
      const { dir } = trackView(table, index, 1)
      look(index)
      worst = Math.min(worst, dir.x * pose.look.x + dir.y * pose.look.y + dir.z * pose.look.z)
    }
    expect(worst).toBeGreaterThan(Math.cos(Math.PI / 180))
    expect(facingBack(table, indexAtT(table, back.from - 0.01))).toBe(false)
    expect(facingBack(table, indexAtT(table, back.to + 0.01))).toBe(false)
  })

  const cases = [['v', 'crow', 18], ['line', 'crow', 14], ['ring', 'balloon', 10], ['spiral', 'crow', 12]] as const
  it.each(cases)('%s: each group lands in the seat\'s view cone facing back, every member in front of it', (formation, type, count) => {
    const slots = formationSlots(formation, count, createRng(1337))
    const groups = slots.reduce((n, s) => Math.max(n, s.group + 1), 0)
    const step = groupStep(table, formation, groups, ahead)
    const reach = maxReadableDistance(type)
    const misses: string[] = []
    let checked = 0
    for (const landing of landings) {
      const riderIndex = indexAhead(table, landing, -ahead.entry)
      const placed = placeFormationWave({ table, riderIndex, camera: trackPoint(table, riderIndex), formation, type, groundFn: () => 0, slots, ride: ahead })
      for (let g = 0; g < groups; g++) {
        const view = indexAhead(table, riderIndex, g * step + ahead.entry)
        if (!facingBack(table, view)) continue
        checked++
        look(view)
        const members = placed.filter((_, i) => slots[i].group === g).map((p) => p.position)
        const centre = members.reduce((c, p) => ({ x: c.x + p.x / members.length, y: c.y + p.y / members.length, z: c.z + p.z / members.length }), { x: 0, y: 0, z: 0 })
        const seat = { eye: pose.eye, dir: pose.look }
        if (bearingCos(seat, centre) < HALF_FOV_COS || dist(centre, pose.eye) > reach) misses.push(`landing ${landing} group ${g}`)
        if (members.some((p) => bearingCos(seat, p) <= 0)) misses.push(`landing ${landing} group ${g}: a member behind the seat`)
      }
    }
    expect(checked).toBeGreaterThan(0)
    expect(misses).toEqual([])
  })
}
)

describe('a group on a long backwards straight', () => {
  it('anchors on the track already ridden, not the straight-ahead fallback', () => {
    const ride = longBackwardsRide()
    const table = withBackwards(buildArcTable(ride.curve), ride.mechanics)
    const back = ride.mechanics.find((m) => m.kind === 'backwards')!
    const ahead: RideAhead = { entry: MECHANICS_SPEEDS.backwards * ENTRY_SECONDS_MAX, window: 600, trackScale: 1 }
    const landing = indexAtT(table, (back.from + back.to) / 2)
    const riderIndex = indexAhead(table, landing, -ahead.entry)
    for (const formation of ['v', 'line', 'ring', 'spiral'] as const) {
      const f = formationFrame(table, riderIndex, formation, 0, ahead, maxReadableDistance('crow'))
      expect(f.seen, formation).toBe(true)
      const behind = (table.s[landing] - table.s[nearestIndex(table, f.track)] + table.length) % table.length
      expect(behind, formation).toBeGreaterThanOrEqual(FORMATIONS[formation].origin.ahead * 0.99)
      expect(behind, formation).toBeLessThan(table.length / 2)
    }
  })
})

describe('level7 hover drones keep out of the towers (#323)', () => {
  const { level, table, groundFn, rideFor } = world(shippedLevels().find((l) => l.id === 'level7')!)
  const clearAir = BIOMES.city.clearAir!(groundFn, table)
  const towers = cityTowers(table)
  const c = DRONE_CLEARANCE
  const profile = rideProfile(table, rideModel(level.track, table), 60)
  const riddenTo = (t: number) => profile[Math.round(t * 10)]
  // The drone's whole drift, not just its centre, stays out of every tower
  const inTower = (p: Vec3) => {
    const up = p.y - groundFn(p.x, p.z) - c.y
    return towers.some((t) => up < t.h && Math.abs(p.x - t.x) < t.w / 2 + c.x && Math.abs(p.z - t.z) < t.d / 2 + c.z)
  }

  it('scatter spawns, as their wave activates', () => {
    const rng = createRng(1337)
    const scatter = ENEMY_PLACEMENT.hoverDrone.scatter as ScatterBand
    let raw = 0
    let blocked = 0
    for (let i = 0; i < 2000; i++) {
      const camera = trackPoint(table, Math.floor(rng() * table.count))
      const p = readableScatterSpawn('hoverDrone', scatter, 'air', table, groundFn, rng)
      if (inTower(p)) raw++
      if (inTower(clearAir(outsideNearField(p, camera)))) blocked++
    }
    expect(raw).toBeGreaterThan(0) // the check would catch an unplaced spawn
    expect(blocked).toBe(0)
  })

  it('formation slots, moved onto a street out of the near field', () => {
    let raw = 0
    let near = 0
    let blocked = 0
    for (const wave of level.enemies.filter((w) => choreographed(w.formation))) {
      const formation = wave.formation as ChoreographedFormation
      const slots = formationSlots(formation, wave.count, createRng(1337))
      for (const fraction of RIDER_FRACTIONS) {
        const riderIndex = Math.round(fraction * (table.count - 1))
        const camera = trackPoint(table, riderIndex)
        const input = { table, riderIndex, camera, formation, type: wave.type, groundFn, slots, ride: rideFor(wave) }
        raw += placeFormationWave(input).filter((p) => inTower(p.position)).length
        const placed = placeFormationWave({ ...input, clearAir })
        blocked += placed.filter((p) => inTower(p.position)).length
        near += placed.filter((p) => dist(p.position, camera) < NEAR_FIELD).length
      }
    }
    expect(raw).toBeGreaterThan(0)
    expect(blocked).toBe(0)
    expect(near).toBe(0) // the move onto a street keeps it out of the rider's face
  })

  it('a tower hides what stands behind it, not what hangs over its roof (#2508)', () => {
    const t = towers.reduce((tallest, o) => (o.h > tallest.h ? o : tallest))
    const eye = { x: t.x - t.w / 2 - 20, y: groundFn(t.x, t.z) + 20, z: t.z }
    const behind = { x: t.x + t.w / 2 + 60, y: eye.y, z: t.z }
    expect(clearAir.hides!(eye, behind)).toBe(true)
    expect(clearAir.hides!({ ...eye, y: eye.y + t.h + 50 }, { ...behind, y: behind.y + t.h + 50 })).toBe(false)
  })

  it.each([['960x540', undefined], ['390x844', narrowView(390 / 844)]] as const)('at least half of the drones before the boss are in open sight of the ride at some look, at %s (#2508)', (_size, narrow) => {
    let open = 0
    let all = 0
    for (const wave of level.enemies.filter((w) => choreographed(w.formation) && (w.spawnDelay ?? 0) < 38)) {
      const ride = rideFor(wave)
      const riderIndex = indexAhead(table, 0, riddenTo(wave.spawnDelay ?? 0))
      const placed = placeFormationWave({
        table, riderIndex, camera: trackPoint(table, riderIndex), formation: wave.formation as ChoreographedFormation, origin: wave.formationOrigin, type: wave.type,
        groundFn, slots: formationSlots(wave.formation as ChoreographedFormation, wave.count, createRng(1337), wave.formationSpread), ride, clearAir, narrow,
      })
      const looks = [2, 3, 4].map((t) => riderFrame(table, indexAhead(table, riderIndex, ride.riddenAfter!(t)), ride.trackScale))
      all += placed.length
      open += placed.filter(({ position: p }) => looks.some((l) => inRiderFrame(l, p, 1500) && !clearAir.hides!(l.eye, p))).length
    }
    expect(open / all).toBeGreaterThan(0.5)
  })

  /** Height over its foot of a bot's face. */
  const BOT_FACE = 25

  it.each([['960x540', undefined], ['390x844', narrowView(390 / 844)]] as const)('the street bots seldom stand behind a tower in the frame, and none on top of another, at %s (#2525)', (_size, narrow) => {
    let closest = Infinity
    let hiddenLooks = 0
    const clearGround = BIOMES.city.clearGround!(groundFn, table)
    for (const wave of level.enemies.filter(besideTrack)) {
      const riderIndex = indexAhead(table, 0, riddenTo(wave.spawnDelay ?? 0))
      const ride = rideFor(wave)
      const placed = placeTracksideWave({
        table, riderIndex, camera: trackPoint(table, riderIndex), type: wave.type, groundFn, ride, clearGround, narrow,
        slots: tracksideSlots(wave.count, 'ground', createRng(1337), wave.formationSpread),
      })
      const looks = [1, 2, 3, 4, 5, 6].map((t) => riderFrame(table, indexAhead(table, riderIndex, ride.riddenAfter!(t)), ride.trackScale))
      hiddenLooks += placed.flatMap((p) => looks.filter((l) => inRiderFrame(l, p, 1500) && clearAir.hides!(l.eye, { ...p, y: p.y + BOT_FACE }))).length
      placed.forEach((p, i) => placed.slice(0, i).forEach((o) => void (closest = Math.min(closest, Math.hypot(p.x - o.x, p.z - o.z)))))
    }
    expect(hiddenLooks).toBeLessThan(13)
    expect(closest).toBeGreaterThan(50)
  })

  it.each([['960x540', undefined], ['390x844', narrowView(390 / 844)]] as const)('a repair drone hovers in the rider\'s sight, by at least two bots the rider sees, at %s (#2525)', (_size, narrow) => {
    const clearGround = BIOMES.city.clearGround!(groundFn, table)
    const waves = level.enemies.filter((w) => w.repairCrew)
    expect(waves).toHaveLength(2)
    for (const wave of waves) {
      const riderIndex = indexAhead(table, 0, riddenTo(wave.spawnDelay ?? 0))
      const ride = rideFor(wave)
      const slots = tracksideSlots(wave.count + 1, 'ground', createRng(1337), wave.formationSpread).map((s, i) => ({ ...s, crew: i === wave.count }))
      const bots = placeTracksideWave({ table, riderIndex, camera: trackPoint(table, riderIndex), type: wave.type, groundFn, ride, clearGround, narrow, slots })
      const [drone] = bots.splice(-1)
      const looks = [1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map((t) => riderFrame(table, indexAhead(table, riderIndex, ride.riddenAfter!(t)), ride.trackScale))
      const seen = (p: Vec3, up: number) => looks.filter((l) => inRiderFrame(l, p, 1500) && !clearAir.hides!(l.eye, { ...p, y: p.y + up })).length
      expect(seen(drone, REPAIR_CREW.hover), wave.waveLabel).toBeGreaterThanOrEqual(3)
      const mendable = bots.filter((b) => Math.hypot(b.x - drone.x, b.z - drone.z) < REPAIR_CREW.reach && seen(b, BOT_FACE) >= 3)
      expect(mendable.length, wave.waveLabel).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('rideAheadOfWaves and tunnel waves (#1369)', () => {
  const level = shippedLevels().find((l) => l.id === 'level1')!
  const table = buildArcTable(createTrackCurve(level.track))
  const speeds = rideModel(level.track, table)
  const { trackScale } = getTrackDimensions(level.track)
  const rides = rideAheadOfWaves(table, speeds, level.enemies, level.boss?.at, trackScale)
  const spread = level.enemies.filter((w) => !w.tunnel && !w.loop)
  const withoutTunnel = rideAheadOfWaves(table, speeds, spread, level.boss?.at, trackScale)

  it('level 1 has a tunnel wave, and it takes no window', () => {
    const tunnel = level.enemies.findIndex((w) => w.tunnel)
    expect(tunnel).toBeGreaterThanOrEqual(0)
    expect(rides[tunnel].seconds).toBe(0)
  })

  it('leaves every other wave the window it has without the tunnel wave (the 13 s wave spreads over 13 to 15 s)', () => {
    const seconds = (rs: typeof rides, waves: readonly EnemyWave[]) => waves.map((w) => rs[waves.indexOf(w)].seconds)
    expect(seconds(rides, level.enemies).filter((_, i) => !level.enemies[i].tunnel && !level.enemies[i].loop)).toEqual(seconds(withoutTunnel, spread))
    const at13 = spread.findIndex((w) => w.spawnDelay === 13)
    expect(withoutTunnel[at13].seconds).toBe(2)
  })
})
