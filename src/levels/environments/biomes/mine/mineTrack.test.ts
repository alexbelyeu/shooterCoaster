import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildMineRide } from './mineTrack'
import { mineLayout, SET } from './mineLayout'
import { SHELL, roofHeight, shellRadius } from './caveShell'
import { FLOOR_Y, GEODE, GEODE_CENTRE, HEADFRAME, PULLEY_SCALE, SPIRE, hallFloor, lakeDepthShare } from './config'

const DEG = 180 / Math.PI

/** Shortest distance from point p to segment ab. */
function toSegment(p: number[], a: number[], b: number[]): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
  const k = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1)))
  return Math.hypot(ap[0] - ab[0] * k, ap[1] - ab[1] * k, ap[2] - ab[2] * k)
}

describe("level 10's first ride and its cave (#1184)", () => {
  const track = shippedLevel('level10').track
  const table = buildArcTable(createTrackCurve(track))
  const layout = mineLayout(table)

  it('lands every storyboard beat on its second', () => {
    const plan = rideModel(track, table).plan!
    const want = track.rideV2!.beats!.map((b) => b.second)
    expect(plan.landed).toHaveLength(want.length)
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
  })

  it('climbs the lift under the headframe and drops 60° down the shaft to the floor', () => {
    const kinds = buildMineRide().markers.map((m) => m.kind)
    for (const k of ['station', 'liftHill', 'airtimeHill', 'helix'] as const) expect(kinds).toContain(k)
    let steepest = 0
    let top = 0
    for (let i = 1; i < table.count && table.s[i] < table.length / 3; i++) {
      top = Math.max(top, table.y[i])
      const ds = table.s[i] - table.s[i - 1]
      const grade = ds > 0 ? Math.asin(Math.min(1, (table.y[i - 1] - table.y[i]) / ds)) : 0
      steepest = Math.max(steepest, grade)
    }
    expect(steepest * DEG).toBeGreaterThanOrEqual(58)
    // The wheel hangs over the crest, clear of the car, under the roof
    expect(HEADFRAME.y - HEADFRAME.radius - top).toBeGreaterThan(150)
    expect(roofHeight(HEADFRAME.x, HEADFRAME.z)).toBeGreaterThan(HEADFRAME.y + HEADFRAME.radius + 30)
  })

  it('stays inside the cave, over the floor and off the lake, and helixes round the spire', () => {
    let wall = Infinity
    let floor = Infinity
    let lake = -Infinity
    let spire = Infinity
    for (let i = 0; i < table.count; i++) {
      const dx = table.x[i] - SHELL.x
      const dy = table.y[i] - SHELL.y
      const dz = table.z[i] - SHELL.z
      const len = Math.hypot(dx, dy, dz)
      wall = Math.min(wall, shellRadius(dx / len, dy / len, dz / len) - len)
      floor = Math.min(floor, table.y[i] - hallFloor(table.x[i], table.z[i]))
      lake = Math.max(lake, lakeDepthShare(table.x[i], table.z[i]))
      spire = Math.min(spire, Math.hypot(table.x[i] - SPIRE.x, table.z[i] - SPIRE.z))
    }
    expect(wall).toBeGreaterThan(300)
    expect(floor).toBeGreaterThan(10)
    expect(lake).toBeLessThan(-0.2)
    expect(spire).toBeGreaterThan(SPIRE.radius * 2)
    expect(spire).toBeLessThan(260)
    expect(FLOOR_Y).toBeGreaterThan(0)
  })

  it('keeps every timber, crystal, cart, web, pulley and drip off the rails, the sets clear round the car', () => {
    expect(layout.beams.length).toBeGreaterThan(100)
    expect(layout.lanterns.length).toBeGreaterThan(20)
    expect(layout.crystals.length).toBeGreaterThan(150)
    expect(layout.carts.length).toBeGreaterThanOrEqual(4)
    expect(layout.webs.length).toBeGreaterThan(10)
    expect(layout.pulleys.length).toBeGreaterThanOrEqual(4)
    expect(layout.drips.length).toBeGreaterThan(layout.pulleys.length)
    // A web's triangle (corner, along the cap, down the post) as points a quarter of each leg apart
    const webPoints = layout.webs.flatMap((w) =>
      [0, 1, 2, 3, 4].flatMap((u) =>
        Array.from({ length: 5 - u }, (_, v) => [0, 1, 2].map((k) => w.at[k] + (w.along[k] * u + w.down[k] * v) / 4)),
      ),
    )
    // The wheel's rim (its tyre included) at the blocks' scale
    const pulleyRadius = (HEADFRAME.radius + 4.5) * PULLEY_SCALE
    const step = 4
    const tooClose: string[] = []
    for (let i = 0; i < table.count; i += step) {
      const p = [table.x[i], table.y[i], table.z[i]]
      for (const b of layout.beams) {
        // The car over the rails, about the rider's eye: what holds the track up stays under it
        if (toSegment([p[0], p[1] + 8, p[2]], b.a, b.b) < b.thick / 2 + 10) tooClose.push(`beam at ${b.a.map(Math.round)}`)
      }
      for (const c of layout.crystals) {
        const tip = [c.at[0] + c.dir[0] * c.height, c.at[1] + c.dir[1] * c.height, c.at[2] + c.dir[2] * c.height]
        if (toSegment(p, c.at, tip) < c.radius + 20) tooClose.push(`crystal at ${c.at.map(Math.round)}`)
      }
      const eye = [p[0], p[1] + 8, p[2]]
      for (const w of webPoints) if (Math.hypot(eye[0] - w[0], eye[1] - w[1], eye[2] - w[2]) < 15) tooClose.push(`web at ${w.map(Math.round)}`)
      for (const q of layout.pulleys) {
        if (Math.hypot(eye[0] - q[0], eye[1] - q[1], eye[2] - q[2]) < pulleyRadius + 20) tooClose.push(`pulley at ${q.map(Math.round)}`)
      }
      for (const d of layout.drips) {
        if (toSegment(eye, d.at, [d.at[0], d.at[1] - d.fall, d.at[2]]) < 15) tooClose.push(`drip at ${d.at.map(Math.round)}`)
      }
    }
    expect([...new Set(tooClose)]).toEqual([])
    expect(SET.cap - SET.thick / 2).toBeGreaterThan(20)
  })

  it('circles the geode clear of its shell, its singing crystal facing the ride (#1340)', () => {
    let nearest = Infinity
    for (let i = 0; i < table.count; i++) {
      if (table.y[i] > GEODE_CENTRE[1] + GEODE.height * 1.1) continue
      nearest = Math.min(nearest, Math.hypot(table.x[i] - SPIRE.x, table.z[i] - SPIRE.z))
    }
    // The shell's lumps reach 7% past its radius; the car and rider keep 30 more
    expect(nearest).toBeGreaterThan(GEODE.radius * 1.07 + 30)
    const singing = layout.crystals[layout.singing]
    expect(singing.height).toBeGreaterThan(SPIRE.height * 0.5)
    expect(Math.atan2(singing.at[2] - SPIRE.z, singing.at[0] - SPIRE.x)).toBeCloseTo(layout.geodeFacing, 5)
  })
})
