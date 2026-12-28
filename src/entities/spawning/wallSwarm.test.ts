import { describe, expect, it } from 'vitest'
import { STILL, world } from '@/testing/placementWorlds'
import { shippedLevels } from '@/levels/shippedLevels'
import type { EnemyWave, WallSurface } from '@/types/level'
import { createRng } from '@/utils/rng'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { RUN_SECONDS } from '@/levels/pacing'
import { HOP } from '../enemies/hopGlideMotion'
import { maxReadableDistance } from '../enemies/enemyReadability'
import { CLIMB } from '../enemies/climbMotion'
import { inRiderFrame, indexAhead, riderFrame } from './riderView'
import { SWARM_SPACING, WALL_START_SPREAD, bystanderSlots, swarmSlots, wallPoint } from './enemyPlacement'
import { BESIDE_DROP, firstLanding, placeWallClimbers, placeWallSwarm } from './wallSwarm'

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
