import { describe, expect, it } from 'vitest'
import { createSplineCurve } from '@/track/curves/SplineCurve'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { planDistance, planSpeed, planTimeAt } from '@/track/rideV2.hot'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { shippedLevel } from '@/levels/shippedLevels'
import { STORYBOARD, buildMineRide, type MineMoment } from './mineTrack'
import { mineLayout, SET } from './mineLayout'
import { SHELL, roofHeight, shellRadius } from './caveShell'
import { COIL_CLEARANCE, FLOOR_Y, GEODE, GEODE_CENTRE, HALL_BOUNDS, HEADFRAME, PULLEY_SCALE, SIDE_RAIL, SPIRE, hallFloor, lakeDepthShare } from './config'

const DEG = 180 / Math.PI

/** Shortest distance from point p to segment ab. */
function toSegment(p: number[], a: number[], b: number[]): number {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]
  const k = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1)))
  return Math.hypot(ap[0] - ab[0] * k, ap[1] - ab[1] * k, ap[2] - ab[2] * k)
}

describe("level 10's ride from the brief and its cave (#1341)", () => {
  const track = shippedLevel('level10').track
  const table = buildArcTable(createTrackCurve(track))
  const plan = rideModel(track, table).plan!
  const layout = mineLayout(table)
  const ride = buildMineRide()
  const knots = createSplineCurve(ride.points)
  /** Arc distance of a storyboard moment, and the second the ride reaches it. */
  const at = (m: MineMoment) => knots.knotT(ride.moments[m]) * table.length
  const second = (m: MineMoment) => planTimeAt(plan, at(m))
  /** Arc samples between two moments. */
  const between = (from: MineMoment, to: MineMoment) => {
    const out: number[] = []
    for (let i = 0; i < table.count; i++) if (table.s[i] >= at(from) && table.s[i] <= at(to)) out.push(i)
    return out
  }

  it('lands every storyboard beat on its second, and every moment within a second of the storyboard', () => {
    const want = track.rideV2!.beats!.map((b) => b.second)
    expect(plan.landed).toHaveLength(want.length)
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
    for (const m of Object.keys(STORYBOARD) as MineMoment[]) expect(Math.abs(second(m) - STORYBOARD[m]), m).toBeLessThanOrEqual(1)
  })

  it('climbs the lift to the headframe and plunges 70° down the shaft under its wheel', () => {
    let steepest = 0
    let top = 0
    for (let i = 1; i < table.count && table.s[i] < at('drift'); i++) {
      top = Math.max(top, table.y[i])
      const ds = table.s[i] - table.s[i - 1]
      steepest = Math.max(steepest, ds > 0 ? Math.asin(Math.min(1, (table.y[i - 1] - table.y[i]) / ds)) : 0)
    }
    expect(steepest * DEG).toBeGreaterThanOrEqual(68)
    // The wheel hangs over the shaft, clear of the car, under the roof
    expect(HEADFRAME.y - HEADFRAME.radius - top).toBeGreaterThan(150)
    expect(roofHeight(HEADFRAME.x, HEADFRAME.z)).toBeGreaterThan(HEADFRAME.y + HEADFRAME.radius + 30)
  })

  it('stays inside the cave and the hall, over the floor, crosses the lake low and helixes round the spire', () => {
    let wall = Infinity
    let floor = Infinity
    let outside = 0
    for (let i = 0; i < table.count; i++) {
      const dx = table.x[i] - SHELL.x
      const dy = table.y[i] - SHELL.y
      const dz = table.z[i] - SHELL.z
      const len = Math.hypot(dx, dy, dz)
      wall = Math.min(wall, shellRadius(dx / len, dy / len, dz / len) - len)
      floor = Math.min(floor, table.y[i] - hallFloor(table.x[i], table.z[i]))
      const { minX, maxX, minZ, maxZ, maxY } = HALL_BOUNDS
      if (table.x[i] < minX || table.x[i] > maxX || table.z[i] < minZ || table.z[i] > maxZ || table.y[i] > maxY!) outside++
    }
    expect(wall).toBeGreaterThan(300)
    expect(floor).toBeGreaterThan(10)
    expect(outside).toBe(0)
    // The crossing: over the lake for 5 s or more, low (the rider's eye under 50 over the water), and under 15 s in all
    const crossing = between('cavern', 'geode')
    const lake = crossing.filter((i) => lakeDepthShare(table.x[i], table.z[i]) > 0.05)
    expect(planTimeAt(plan, table.s[lake[lake.length - 1]]) - planTimeAt(plan, table.s[lake[0]])).toBeGreaterThan(5)
    expect(Math.max(...lake.map((i) => table.y[i]))).toBeLessThan(40)
    expect(second('geode') - second('cavern')).toBeLessThan(15)
    // The helix and the coil circle the spire
    const round = between('helix', 'brake').map((i) => Math.hypot(table.x[i] - SPIRE.x, table.z[i] - SPIRE.z))
    expect(Math.min(...round)).toBeGreaterThan(SPIRE.radius * 4)
    expect(Math.max(...round) - Math.min(...round)).toBeLessThan(20)
    expect(FLOOR_Y).toBeGreaterThan(0)
  })

  it('points the geode straight at the spire for two seconds or more', () => {
    let framed = 0
    for (let t = second('geode') - 1; t < second('helix'); t += 0.1) {
      const d = planDistance(plan, t)
      const i = Math.min(table.count - 2, Math.round((d / table.length) * (table.count - 1)))
      const nose = Math.atan2(table.x[i + 1] - table.x[i], table.z[i + 1] - table.z[i])
      const off = Math.atan2(SPIRE.x - table.x[i], SPIRE.z - table.z[i]) - nose
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 20 / DEG) framed += 0.1
    }
    expect(framed).toBeGreaterThanOrEqual(2)
  })

  it('brakes as the coil ends: the run ends on the fight', () => {
    expect(planSpeed(plan, second('brake') + 3)).toBeLessThan(60)
  })

  it('runs a side rail beside the drift for about 6 s, outside its timber sets', () => {
    const rail = layout.sideRail
    const nearest = (p: number[]) => {
      let best = 0
      for (let i = 1; i < table.count; i++) if ((table.x[i] - p[0]) ** 2 + (table.z[i] - p[2]) ** 2 < (table.x[best] - p[0]) ** 2 + (table.z[best] - p[2]) ** 2) best = i
      return { s: table.s[best], d: Math.hypot(table.x[best] - p[0], table.z[best] - p[2]) }
    }
    const [first, last] = [nearest(rail[0]), nearest(rail[rail.length - 1])]
    const seconds = planTimeAt(plan, last.s) - planTimeAt(plan, first.s)
    expect(seconds).toBeGreaterThan(5)
    expect(seconds).toBeLessThan(8)
    expect(planTimeAt(plan, first.s)).toBeGreaterThan(second('drift'))
    expect(planTimeAt(plan, last.s)).toBeLessThan(second('cavern'))
    for (const p of rail) expect(Math.abs(nearest(p).d - SIDE_RAIL.offset)).toBeLessThan(6)
  })

  it('keeps every timber, crystal, cart, web, pulley and drip off the rails, the sets clear round the car, the coil clear for the Wyrm', () => {
    expect(layout.beams.length).toBeGreaterThan(100)
    expect(layout.lanterns.length).toBeGreaterThan(15) // the drift's sets are dark (#1410)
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
    const coil = new Set(between('coil', 'brake'))
    const step = 4
    const tooClose: string[] = []
    for (let i = 0; i < table.count; i += step) {
      const p = [table.x[i], table.y[i], table.z[i]]
      const room = coil.has(i) ? COIL_CLEARANCE : 0
      for (const b of layout.beams) {
        // The car over the rails, about the rider's eye: what holds the track up stays under it
        if (toSegment([p[0], p[1] + 8, p[2]], b.a, b.b) < b.thick / 2 + Math.max(10, room)) tooClose.push(`beam at ${b.a.map(Math.round)}`)
      }
      for (const c of layout.crystals) {
        const tip = [c.at[0] + c.dir[0] * c.height, c.at[1] + c.dir[1] * c.height, c.at[2] + c.dir[2] * c.height]
        if (toSegment(p, c.at, tip) < c.radius + Math.max(20, room)) tooClose.push(`crystal at ${c.at.map(Math.round)}`)
      }
      for (const c of layout.carts) if (room && Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]) < room) tooClose.push(`cart at ${c.x}`)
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

  it('hangs stalactites from the roof, every one clear of the track and the headframe (#2129)', () => {
    expect(layout.stalactites.length).toBeGreaterThan(60)
    let nearest = Infinity
    for (const st of layout.stalactites) {
      const tip = [st.at[0] + st.lean[0], st.at[1] - st.length, st.at[2] + st.lean[1]]
      expect(st.at[1]).toBeGreaterThan(roofHeight(st.at[0], st.at[2]))
      expect(tip[1]).toBeGreaterThan(FLOOR_Y + 300)
      for (let i = 0; i < table.count; i++) nearest = Math.min(nearest, toSegment([table.x[i], table.y[i], table.z[i]], st.at, tip))
      expect(Math.hypot(st.at[0] - HEADFRAME.x, st.at[2] - HEADFRAME.z)).toBeGreaterThan(HEADFRAME.radius * 2)
    }
    expect(nearest).toBeGreaterThan(100)
  })
})
