import { describe, expect, it } from 'vitest'
import { RIDER_FRACTIONS, besideTrack, choreographed, dist, world } from '@/dev/placementWorlds'
import { shippedLevels } from '@/levels/shippedLevels'
import type { Vec3 } from '@/utils/vec3'
import { createRng } from '@/utils/rng'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { BASE_VERTICAL_FOV, fovForAspect } from '@/track/cameraFov.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { BIOMES } from '@/levels/environments/biomeRegistry'
import { cityTowers } from '@/levels/environments/biomes/city/cityLayout'
import { REPAIR_CREW } from '@/entities/enemies/botRepair.hot'
import { REFERENCE_FOV_DEG, maxReadableDistance } from '../enemies/enemyReadability'
import { DRONE_CLEARANCE } from '../enemies/hoverDroneMotion'
import { NEAR_FIELD, insideBounds, outsideNearField } from './placementBounds'
import { inFrustum, inRiderFrame, indexAhead, riderFrame, trackPoint, trackView } from './riderView'
import { formationSlots, type ChoreographedFormation } from './formations'
import { placeFormationWave } from './formationWave'
import { tracksideSlots } from './tracksideSlots'
import { ENEMY_PLACEMENT, readableScatterSpawn, type ScatterBand } from './enemyPlacement'
import { placeTracksideWave } from './tracksideWave'
import { narrowView } from './narrowView'

const STATION_CLEAR = 200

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

describe('level10: the plunge down the shaft (#3052)', () => {
  const { level, table, groundFn, bounds, rideFor, trackScale } = world(shippedLevels().find((l) => l.id === 'level10')!)
  // The lone bats for a fast shot (#3369) come on top of it.
  const plunge = level.enemies.filter((w) => w.count > 1 && (w.spawnDelay === 5 || w.spawnDelay === 6))
  const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)
  const tenths = Array.from({ length: 12 }, (_, i) => 80 + i)

  it.each([['desktop', 16 / 9], ['upright phone', 390 / 844]])('%s: two bats of it are in the frame from the crest to the foot, 8 to 9.1 s, and three at 9 s (#3279)', (_, aspect) => {
    const tanUp = Math.tan((fovForAspect(BASE_VERTICAL_FOV, aspect) * Math.PI) / 360)
    for (const seed of [1337, 1, 7]) {
      const bats = plunge.flatMap((wave) => {
        const riderIndex = indexAhead(table, 0, profile[wave.spawnDelay! * 10])
        return placeFormationWave({
          table, riderIndex, camera: trackView(table, riderIndex, trackScale).eye, formation: wave.formation as ChoreographedFormation,
          origin: wave.formationOrigin, type: wave.type, groundFn, bounds, ride: rideFor(wave),
          slots: formationSlots(wave.formation as ChoreographedFormation, wave.count, createRng(seed), wave.formationSpread),
        }).map((p) => p.position)
      })
      expect(bats).toHaveLength(7)
      const thin = tenths.filter((t) => {
        const frame = riderFrame(table, indexAhead(table, 0, profile[t]), trackScale)
        return bats.filter((p) => inFrustum(frame, p, maxReadableDistance('bat'), tanUp * aspect, tanUp)).length < 2
      })
      expect(thin, `seed ${seed}: tenths of a second with fewer`).toEqual([])
      const atTheFoot = riderFrame(table, indexAhead(table, 0, profile[90]), trackScale)
      expect(bats.filter((p) => inFrustum(atTheFoot, p, maxReadableDistance('bat'), tanUp * aspect, tanUp)).length, `seed ${seed}: in the frame at 9 s`).toBeGreaterThanOrEqual(3)
    }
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
    for (const wave of level.enemies.filter((w) => w.type === 'hoverDrone' && choreographed(w.formation))) {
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
