import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { HALF_FOV_COS, RIDER_FRACTIONS, bearingCos, choreographed, dist, longBackwardsRide, nearestIndex, world } from '@/testing/placementWorlds'
import { createRng } from '@/utils/rng'
import { riddenAt } from '@/track/ridePhysics.hot'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { RUN_SECONDS } from '@/levels/pacing'
import { getTrackDimensions } from '@/track/trackDimensions'
import { hardRouteFor, withBackwards } from '@/track/mechanics'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { indexAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { MECHANICS_SPEEDS, buildMechanicsRide } from '@/track/elements/mechanicsRide'
import { buildArcTable } from '@/track/arcLength'
import { createSeatPose, seatPose } from '@/track/seatPose.hot'
import { DEMO_EYE } from '@/track/elements/demoRide'
import { ENEMY_SILHOUETTE, maxReadableDistance } from '../enemies/enemyReadability'
import { TITAN_THROWS } from '../bosses/titanMotion.hot'
import { FORMATIONS, formationFrame, formationSlots, groupStep, type ChoreographedFormation } from './formations'
import { ENEMY_PLACEMENT, WATER_Y } from './enemyPlacement'
import { facingBack, inRiderFrame, indexAhead, riderFrame, trackPoint, trackView } from './riderView'
import { placeFormationWave } from './formationWave'
import { AIR_CLEARANCE, NEAR_FIELD, insideBounds } from './placementBounds'
import { marchHeading, marchMoving } from './formationMotion'
import { ENTRY_SECONDS_MAX, RIDE_PACE_SLACK, rideAheadOfWaves, rideToMerge, type RideAhead } from './rideAhead'
import { tracksideAhead, tracksideSlots } from './tracksideSlots'

const worlds = shippedLevels().filter((l) => l.enemies.some((w) => choreographed(w.formation))).map(world)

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
