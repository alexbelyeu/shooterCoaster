import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import type { TrackParams } from '@/types/level'
import { buildJungleRide, JUNGLE_TRACK } from './jungleTrack'
import { CLIFF, FALLS, RAVINE, TEMPLE, TEMPLE_PASSAGE } from './config'
import { curtainCrossings } from './curtain'

const DEG = 180 / Math.PI

// The authored ride and the one the game ships (`jungleLevel.ts`, rounded to whole units by `gen-ride-levels.mjs`).
describe.each([
  ['as shipped', shippedLevel('level8').track],
  ['as authored', JUNGLE_TRACK],
] as [string, TrackParams][])("level 8's ride (#1009), %s", (_name, track) => {
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const plan = rideModel(track, table).plan!
  const eye = getTrackDimensions(track).eyeHeight
  const ride = buildJungleRide()
  const flat = (i: number, x: number, z: number) => Math.hypot(table.x[i] - x, table.z[i] - z)
  /** Sample `i` in the temple's model frame (`walls.ts` `toWorld`, inverted). */
  const templeFrame = (i: number) => {
    const [dx, dz, c, s] = [table.x[i] - TEMPLE.x, table.z[i] - TEMPLE.z, Math.cos(TEMPLE.yaw), Math.sin(TEMPLE.yaw)]
    return { x: dx * c - dz * s, z: dx * s + dz * c }
  }

  it('lands every storyboard beat on its second', () => {
    const want = track.ride === 'v2' ? track.rideV2!.beats!.map((b) => b.second) : []
    expect(plan.landed).toHaveLength(want.length)
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
  })

  it("has the kit's elements: a station, a lift hill, airtime and a helix", () => {
    const kinds = ride.markers.map((m) => m.kind)
    for (const k of ['station', 'liftHill', 'airtimeHill', 'slowMotion', 'helix'] as const) expect(kinds).toContain(k)
  })

  it('drops at least 60° off the lift, from over the treetops to the valley floor', () => {
    let steepest = 0
    let top = 0
    let bottom = Infinity
    for (let i = 1; i < table.count && table.s[i] < table.length / 3; i++) {
      const ds = table.s[i] - table.s[i - 1]
      if (ds > 0) steepest = Math.max(steepest, Math.asin(Math.min(1, (table.y[i - 1] - table.y[i]) / ds)))
      top = Math.max(top, table.y[i])
      bottom = Math.min(bottom, table.y[i])
    }
    expect(steepest * DEG).toBeGreaterThanOrEqual(60)
    expect(top).toBeGreaterThan(300)
    expect(top - bottom).toBeGreaterThan(250)
  })

  it('keeps clear of the temple but through its passage, and of the cliff behind the waterfall', () => {
    let temple = Infinity
    let cliff = Infinity
    const dark = track.darkSections ?? []
    expect(dark).toHaveLength(1)
    const [inside, lit, off, rail] = [0, 0, 0, 0].map(() => ({ n: 0, worst: 0 }))
    for (let i = 0; i < table.count; i++) {
      cliff = Math.min(cliff, flat(i, CLIFF.x, CLIFF.z))
      const m = templeFrame(i)
      if (Math.abs(m.z - TEMPLE_PASSAGE.z) > TEMPLE_PASSAGE.halfWidth) {
        temple = Math.min(temple, Math.hypot(Math.max(0, Math.abs(m.x) - TEMPLE.base), Math.max(0, Math.abs(m.z) - TEMPLE.base)))
        continue
      }
      if (Math.abs(m.x) > TEMPLE.base) continue
      // Inside the bottom tier (#1238): in the dark, centred in the passage, its rails at their height over the floor
      inside.n++
      if (table.t[i] < dark[0].from + dark[0].ramp || table.t[i] > dark[0].to - dark[0].ramp) lit.n++
      off.worst = Math.max(off.worst, Math.abs(m.z - TEMPLE_PASSAGE.z))
      rail.worst = Math.max(rail.worst, Math.abs(table.y[i] - TEMPLE.ground - TEMPLE_PASSAGE.rail))
    }
    expect(inside.n * (table.length / table.count)).toBeGreaterThan(2 * TEMPLE.base - 20)
    expect(lit.n).toBe(0)
    expect(off.worst).toBeLessThan(TEMPLE_PASSAGE.halfWidth / 4)
    expect(rail.worst).toBeLessThan(1)
    expect(TEMPLE_PASSAGE.height - TEMPLE_PASSAGE.rail).toBeGreaterThan(3 * eye)
    // Off the passage's line, clear of the bottom tier's footprint; the cliff's lip overhangs to 1.08 its radius (`Features.tsx`)
    expect(temple).toBeGreaterThan(100)
    expect(cliff - 1.08 * CLIFF.radius).toBeGreaterThan(3 * eye)
  })

  it('passes behind the waterfall: in through its curtain, along under the cliff and out through it again (#1224)', () => {
    const crossings = curtainCrossings(table)
    expect(crossings.map((c) => c.in)).toEqual([true, false])
    const [inAt, outAt] = crossings.map((c) => c.index)
    const behind = table.s[outAt] - table.s[inAt]
    expect(behind).toBeGreaterThan(150)
    // Under the falling water, low enough that the sheet hangs over the car on its way through
    for (const { index } of crossings) expect(table.y[index] - FALLS.ground).toBeLessThan(FALLS.drop / 2)
  })

  it('rides the airtime crest in front of the waterfall', () => {
    const crest = ride.markers.find((m) => m.kind === 'slowMotion')!
    const p = ride.points[Math.round((crest.from + crest.to) / 2)]
    expect(Math.hypot(p.x - FALLS.x, p.z - FALLS.z)).toBeLessThan(450)
  })

  it('jumps the ravine: its flight crosses the gorge from beyond one wall to beyond the other (#1181)', () => {
    const jump = track.mechanics!.find((m) => m.kind === 'jumpGap')!
    const [dx, dz] = [RAVINE.bx - RAVINE.ax, RAVINE.bz - RAVINE.az]
    /** Signed distance from the ravine's line, positive on its north side. */
    const off = (t: number) => {
      const p = curve.getPointAt(t)
      return ((p.x - RAVINE.ax) * dz - (p.z - RAVINE.az) * dx) / Math.hypot(dx, dz)
    }
    const clear = RAVINE.halfWidth + RAVINE.wall / 2
    expect(Math.sign(off(jump.from))).toBe(-Math.sign(off(jump.to)))
    expect(Math.min(Math.abs(off(jump.from)), Math.abs(off(jump.to)))).toBeGreaterThan(clear)
  })

  it('never passes another stretch of itself within 8 eye heights', () => {
    let closest = Infinity
    for (let i = 0; i < table.count; i += 4) {
      for (let j = i + 4; j < table.count; j += 4) {
        const apart = table.s[j] - table.s[i]
        if (apart < 40 * eye || table.length - apart < 40 * eye) continue
        closest = Math.min(closest, Math.hypot(table.x[i] - table.x[j], table.y[i] - table.y[j], table.z[i] - table.z[j]))
      }
    }
    expect(closest).toBeGreaterThan(8 * eye)
  })
})
