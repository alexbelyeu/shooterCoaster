import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE } from '@/track/ridePhysics.hot'
import { ROC_CARRY } from '@/entities/bosses/stormRocMotion.hot'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildSkyRide } from './skyTrack'
import { planTowers } from '@/track/supportTowers'
import { getTrackDimensions } from '@/track/trackDimensions'
import { onHarbourTurf, onTurf, skyFloor, skyLayout } from './skyLayout'
import { AIRSHIP, CLOUD_Y, FALL_ISLE, HARBOUR, JUMP_ISLES, LIGHTHOUSE, MAST } from './config'

const DEG = 180 / Math.PI

describe("level 9's ride and its islands (#1172, #1175)", () => {
  const track = shippedLevel('level9').track
  const table = buildArcTable(createTrackCurve(track))
  const flat = (i: number, x: number, z: number) => Math.hypot(table.x[i] - x, table.z[i] - z)
  /** The table's sample nearest track parameter `t`. */
  const at = (t: number) => {
    let i = 0
    while (i < table.count - 1 && table.t[i] < t) i++
    return i
  }
  const { islands, falls } = skyLayout(table)

  it('lands every storyboard beat on its second', () => {
    const plan = rideModel(track, table).plan!
    const want = track.rideV2!.beats!.map((b) => b.second)
    expect(plan.landed).toHaveLength(want.length)
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
  })

  it("has a station launch, a lift hill and a drop of 60° off Harbour Island's edge", () => {
    const kinds = buildSkyRide().markers.map((m) => m.kind)
    for (const k of ['station', 'liftHill', 'jumpGap', 'airtimeHill', 'corkscrew', 'helix'] as const) expect(kinds).toContain(k)
    let steepest = 0
    let steepAt = 0
    for (let i = 1; i < table.count && table.s[i] < table.length / 3; i++) {
      const ds = table.s[i] - table.s[i - 1]
      const grade = ds > 0 ? Math.asin(Math.min(1, (table.y[i - 1] - table.y[i]) / ds)) : 0
      if (grade > steepest) [steepest, steepAt] = [grade, i]
    }
    expect(steepest * DEG).toBeGreaterThanOrEqual(58)
    // The steepest of the drop is past the island's edge, over the cloud sea
    expect(flat(steepAt, HARBOUR.x, HARBOUR.z)).toBeGreaterThan(HARBOUR.radius)
  })

  it('dives under the cloud sea once, inside the whiteout, and rides high over it everywhere else', () => {
    const [white] = track.darkSections!
    expect(white.look).toBe('cloud')
    const eye = getTrackDimensions(track).eyeHeight
    let low = Infinity
    let highOutside = Infinity
    for (let i = 0; i < table.count; i++) {
      low = Math.min(low, table.y[i])
      // The eye under the cloud top only where the white is full, past its ramp in
      const inWhite = table.t[i] > white.from + white.ramp && table.t[i] < white.to - white.ramp
      if (table.y[i] + eye < CLOUD_Y) expect(inWhite).toBe(true)
      if (table.t[i] > white.to + 0.05) highOutside = Math.min(highOutside, table.y[i] - CLOUD_Y)
    }
    expect(low).toBeLessThan(CLOUD_Y - 2 * eye)
    expect(highOutside).toBeGreaterThan(200)
  })

  it('passes the lighthouse, the waterfall and the mooring mast close, the airship clear', () => {
    let light = Infinity
    let mast = Infinity
    let ship = Infinity
    const fall = falls[0]
    let byFall = Infinity
    const head = { x: MAST.x, y: HARBOUR.top + MAST.height - AIRSHIP.radius * 0.2, z: MAST.z }
    const along = { x: -Math.sin(AIRSHIP.yaw), z: -Math.cos(AIRSHIP.yaw) }
    for (let i = 0; i < table.count; i++) {
      light = Math.min(light, flat(i, LIGHTHOUSE.x, LIGHTHOUSE.z))
      mast = Math.min(mast, flat(i, MAST.x, MAST.z))
      const u = Math.min(Math.max((table.x[i] - head.x) * along.x + (table.z[i] - head.z) * along.z, 0), AIRSHIP.length)
      ship = Math.min(ship, Math.hypot(table.x[i] - head.x - u * along.x, table.y[i] - head.y, table.z[i] - head.z - u * along.z))
      // Beside the sheet's face, between its top and the cloud sea
      if (Math.abs(table.z[i] - fall.z) < fall.width / 2 && table.y[i] < fall.top && table.y[i] > fall.top - fall.length) {
        byFall = Math.min(byFall, Math.abs(table.x[i] - fall.x))
      }
    }
    expect(light).toBeGreaterThan(LIGHTHOUSE.radius + 40)
    expect(light).toBeLessThan(140)
    expect(byFall).toBeGreaterThan(25)
    expect(byFall).toBeLessThan(80)
    expect(mast).toBeGreaterThan(60)
    expect(mast).toBeLessThan(120)
    expect(ship).toBeGreaterThan(AIRSHIP.radius + 20)
    // The corkscrew's middle is level with the mast, below its head
    const cork = buildSkyRide().markers.find((m) => m.kind === 'corkscrew')!
    const curve = createTrackCurve(track) as ReturnType<typeof createTrackCurve> & { knotT(i: number): number }
    const mid = at(curve.knotT(Math.round((cork.from + cork.to) / 2)))
    expect(Math.abs(table.z[mid] - MAST.z)).toBeLessThan(60)
    expect(table.y[mid]).toBeLessThan(HARBOUR.top + MAST.height)
  })

  it('jumps the gap between the two jump islands', () => {
    const jump = track.mechanics!.find((m) => m.kind === 'jumpGap')!
    const [from, to] = [at(jump.from), at(jump.to)]
    const near = (i: number, isle: (typeof JUMP_ISLES)[number]) => flat(i, isle.x, isle.z) < isle.radius + 40
    expect(near(from, JUMP_ISLES[0])).toBe(true)
    expect(near(to, JUMP_ISLES[1])).toBe(true)
    const mid = at((jump.from + jump.to) / 2)
    expect(JUMP_ISLES.some((isle) => onTurf(isle, table.x[mid], table.z[mid]))).toBe(false)
  })

  it("breaks the finale's straight twice (#1498): a hump each, its rails breakable, ridden at 51.5 s and 56.4 s", () => {
    const spans = track.mechanics!.filter((m) => m.kind === 'jumpGap' && m.breakable)
    expect(spans).toHaveLength(2)
    const profile = rideProfile(table, rideModel(track, table), 62)
    const reached = (t: number) => profile.findIndex((d) => d >= t * table.length) / PROFILE_RATE
    expect(reached(spans[0].from)).toBeCloseTo(51.5, 0)
    expect(reached(spans[1].from)).toBeCloseTo(56.4, 0)
    for (const m of spans) {
      // Wider than the Fortress's rock, so it breaks the span, and flown in under a second.
      expect((m.to - m.from) * table.length).toBeGreaterThan(2 * ROC_CARRY.rockRadius - 80)
      expect(reached(m.to) - reached(m.from)).toBeLessThan(1)
    }
  })

  it('floats every island off the rails and apart, above the cloud sea', () => {
    expect(islands.length).toBeGreaterThan(20)
    // Harbour Island and the jump's islands carry the rails; the rest float clear of them
    for (const isle of islands.slice(1).filter((i) => !JUMP_ISLES.some((j) => j.x === i.x && j.z === i.z))) {
      let near = Infinity
      for (let i = 0; i < table.count; i++) near = Math.min(near, flat(i, isle.x, isle.z))
      expect(near).toBeGreaterThan(isle.radius)
      expect(isle.top).toBeGreaterThan(CLOUD_Y + 100)
    }
    expect(islands[1]).toMatchObject({ x: FALL_ISLE.x, z: FALL_ISLE.z })
  })

  it('stands the towers over the islands on their turf, none hanging under one', () => {
    const curve = createTrackCurve(track)
    const { towers } = planTowers(curve, table, getTrackDimensions(track), skyFloor)
    const turfs = [HARBOUR, ...JUMP_ISLES]
    const onIsle = turfs.map((isle) => towers.filter((t) => t.feet.every((f) => f.y === skyFloor(isle.x, isle.z) && onTurf(isle, f.x, f.z))))
    expect(onIsle[0].length).toBeGreaterThan(3)
    for (const jumpIsle of onIsle.slice(1)) expect(jumpIsle.length).toBeGreaterThan(0)
    // Every other tower stands off the turf, every foot down in the cloud sea
    const hanging = towers.filter(
      (t) => !onIsle.some((o) => o.includes(t)) && (turfs.some((isle) => onTurf(isle, t.x, t.z)) || t.feet.some((f) => f.y !== CLOUD_Y)),
    )
    expect(hanging.map((t) => [Math.round(t.x), Math.round(t.z)])).toEqual([])
    expect([onHarbourTurf(HARBOUR.x, HARBOUR.z + HARBOUR.radius - 1), onHarbourTurf(HARBOUR.x, HARBOUR.z + HARBOUR.radius + 1)]).toEqual([true, false])
  })
})
