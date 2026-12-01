import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildSkyRide } from './skyTrack'
import { planTowers } from '@/track/supportTowers'
import { getTrackDimensions } from '@/track/trackDimensions'
import { onHarbourTurf, skyFloor, skyLayout } from './skyLayout'
import { CLOUD_Y, HARBOUR, LIGHTHOUSE, MAST } from './config'

const DEG = 180 / Math.PI

describe("level 9's first ride and its islands (#1172)", () => {
  const track = shippedLevel('level9').track
  const table = buildArcTable(createTrackCurve(track))
  const flat = (i: number, x: number, z: number) => Math.hypot(table.x[i] - x, table.z[i] - z)

  it('lands every storyboard beat on its second', () => {
    const plan = rideModel(track, table).plan!
    const want = track.rideV2!.beats!.map((b) => b.second)
    expect(plan.landed).toHaveLength(want.length)
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
  })

  it("has a station launch, a lift hill and a drop of 60° off Harbour Island's edge", () => {
    const kinds = buildSkyRide().markers.map((m) => m.kind)
    for (const k of ['station', 'liftHill', 'airtimeHill', 'helix'] as const) expect(kinds).toContain(k)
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

  it('rides high over the cloud sea and clear of the lighthouse and the mast', () => {
    let low = Infinity
    let light = Infinity
    let mast = Infinity
    for (let i = 0; i < table.count; i++) {
      low = Math.min(low, table.y[i])
      light = Math.min(light, flat(i, LIGHTHOUSE.x, LIGHTHOUSE.z))
      mast = Math.min(mast, flat(i, MAST.x, MAST.z))
    }
    expect(low - CLOUD_Y).toBeGreaterThan(200)
    expect(light).toBeGreaterThan(120)
    expect(mast).toBeGreaterThan(200)
  })

  it('floats every island off the rails and apart, above the cloud sea', () => {
    const { islands } = skyLayout(table)
    expect(islands.length).toBeGreaterThan(20)
    for (const isle of islands.slice(1)) {
      let near = Infinity
      for (let i = 0; i < table.count; i++) near = Math.min(near, flat(i, isle.x, isle.z))
      expect(near).toBeGreaterThan(isle.radius)
      expect(isle.top).toBeGreaterThan(CLOUD_Y + 100)
    }
  })

  it("stands the towers over Harbour Island on its turf, none hanging under it", () => {
    const curve = createTrackCurve(track)
    const { towers } = planTowers(curve, table, getTrackDimensions(track), skyFloor)
    const onTurf = towers.filter((t) => t.feet.every((f) => f.y === skyFloor(HARBOUR.x, HARBOUR.z)))
    expect(onTurf.length).toBeGreaterThan(3)
    // Every other tower stands off the turf, every foot down in the cloud sea
    const hanging = towers.filter((t) => !onTurf.includes(t) && (onHarbourTurf(t.x, t.z) || t.feet.some((f) => f.y !== CLOUD_Y)))
    expect(hanging.map((t) => [Math.round(t.x), Math.round(t.z)])).toEqual([])
    expect([onHarbourTurf(HARBOUR.x, HARBOUR.z + HARBOUR.radius - 1), onHarbourTurf(HARBOUR.x, HARBOUR.z + HARBOUR.radius + 1)]).toEqual([true, false])
  })
})
