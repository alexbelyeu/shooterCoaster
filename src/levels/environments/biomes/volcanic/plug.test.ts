import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import { coneRadius, VOLCANO_SITE } from '../../volcanoGeometry'
import { INFERNO_TRACK, VOLCANO_BASE_Y } from './infernoTrack'
import { INFERNO_TOWER, PLUG, PLUG_AXIS, SEAM_COUNT, coneEntryT, dropFloorT, plugBlow, plugCentre, seamPoints, seamsOpen } from './plug'

const track = shippedLevel('level5').track
const table = buildArcTable(createTrackCurve(track))
/** The rider's eye at the tower's top, where the car stops before the fall, looking east along the rails. */
const eye = { x: INFERNO_TOWER.x, y: VOLCANO_BASE_Y + INFERNO_TOWER.topUp + getTrackDimensions({ scalar: track.scalar }).eyeHeight, z: INFERNO_TOWER.z }
const seams = seamPoints(VOLCANO_BASE_Y)
const centre = plugCentre(VOLCANO_BASE_Y)
const DEG = 180 / Math.PI

describe("level 5's plug (#1379)", () => {
  it('sits on the inner wall across the axis from the drop tower, under its top and over its floor', () => {
    expect(centre.x).toBeGreaterThan(VOLCANO_SITE.x)
    expect(Math.abs(Math.hypot(centre.x - VOLCANO_SITE.x, centre.z - VOLCANO_SITE.z) - coneRadius(PLUG.up))).toBeLessThan(PLUG.sink + 1)
    expect(PLUG.up).toBeLessThan(INFERNO_TOWER.topUp)
    expect(PLUG.up - PLUG.radius).toBeGreaterThan(INFERNO_TOWER.floorUp)
    // Its face looks into the cone, toward the tower.
    expect(PLUG_AXIS.x * (eye.x - centre.x) + PLUG_AXIS.y * (eye.y - centre.y)).toBeGreaterThan(0)
  })

  it("is in the tower stop's frame: every seam near the car's look east, facing it, apart from the others", () => {
    expect(seams).toHaveLength(SEAM_COUNT)
    const looks = seams.map((s) => {
      const d = { x: s.x - eye.x, y: s.y - eye.y, z: s.z - eye.z }
      const len = Math.hypot(d.x, d.y, d.z)
      const facing = -(PLUG_AXIS.x * d.x + PLUG_AXIS.y * d.y + PLUG_AXIS.z * d.z) / len
      return { yaw: Math.atan2(d.z, d.x) * DEG, pitch: Math.asin(d.y / len) * DEG, facing }
    })
    expect(looks.every((l) => Math.abs(l.yaw) < 10 && Math.abs(l.pitch) < 10 && l.facing > 0.6)).toBe(true)
    // Each its own shot: further apart than two of their reaches.
    for (let i = 0; i < SEAM_COUNT; i++) {
      const a = seams[i]
      const b = seams[(i + 1) % SEAM_COUNT]
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(2 * PLUG.seamHitRadius)
    }
    expect(seams[0].y).toBeGreaterThan(Math.max(seams[1].y, seams[2].y))
  })

  it('stands clear of the track and the tower', () => {
    let nearest = Infinity
    for (let i = 0; i < table.count; i++) nearest = Math.min(nearest, Math.hypot(table.x[i] - centre.x, table.y[i] - centre.y, table.z[i] - centre.z))
    expect(nearest).toBeGreaterThan(PLUG.radius + 500)
  })

  it("blows when the rider's third seam is hit, else on its own at the drop's floor", () => {
    const floorT = dropFloorT(table, VOLCANO_BASE_Y)
    const drop = INFERNO_TRACK.mechanics!.find((m) => m.kind === 'dropTrack')!
    expect(floorT).toBeGreaterThan(drop.from)
    expect(floorT).toBeCloseTo(drop.to, 2)
    expect(plugBlow(SEAM_COUNT - 1, floorT - 0.001, floorT)).toBeNull()
    expect(plugBlow(SEAM_COUNT, floorT - 0.001, floorT)).toBe('rider')
    expect(plugBlow(0, floorT, floorT)).toBe('timer')
    expect(plugBlow(SEAM_COUNT, floorT, floorT)).toBe('rider')
  })

  it("opens its seams only inside the cone (#1464): from the hole at the lift's top, before the tower stop, to the drop's floor", () => {
    const entryT = coneEntryT(table, VOLCANO_BASE_Y)
    const floorT = dropFloorT(table, VOLCANO_BASE_Y)
    const drop = INFERNO_TRACK.mechanics!.find((m) => m.kind === 'dropTrack')!
    expect(entryT).toBeGreaterThan(0.2)
    expect(entryT).toBeLessThan(drop.from)
    expect(seamsOpen(0, entryT, floorT)).toBe(false)
    expect(seamsOpen(entryT - 0.001, entryT, floorT)).toBe(false)
    expect(seamsOpen(entryT, entryT, floorT)).toBe(true)
    expect(seamsOpen(drop.from, entryT, floorT)).toBe(true)
    expect(seamsOpen(floorT, entryT, floorT)).toBe(false)
    const i = table.t.findIndex((t) => t >= entryT + 0.002)
    const up = table.y[i] - VOLCANO_BASE_Y
    expect(Math.hypot(table.x[i] - VOLCANO_SITE.x, table.z[i] - VOLCANO_SITE.z)).toBeLessThan(coneRadius(up))
  })

  it('throws on a track that never rides into the cone', () => {
    const flat = { t: Float64Array.of(0, 1), x: Float64Array.of(0, 1), y: Float64Array.of(0, 0), z: Float64Array.of(0, 0), count: 2 }
    expect(() => coneEntryT(flat, VOLCANO_BASE_Y)).toThrow()
  })
})
