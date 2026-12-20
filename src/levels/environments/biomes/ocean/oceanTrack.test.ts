import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { distanceAtT } from '@/track/arcLength.hot'
import { rideModel } from '@/track/ridePhysics'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { getTunnelDims } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import type { TrackParams } from '@/types/level'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { buildOceanRide, OCEAN_SEA_ARCH, OCEAN_TRACK } from './oceanTrack'
import { OCEAN_SEA_ARCH as SHIPPED_ARCH } from './oceanLevel'
import { ARCH_LEG_ANGLE, seaArchClearance, seaArchShape } from './seaArch'

// The authored ride and the one the game ships (`oceanLevel.ts`, rounded by `gen-ride-levels.mjs`).
describe.each([
  ['as shipped', shippedLevel('level3').track],
  ['as authored', OCEAN_TRACK],
] as [string, TrackParams][])("level 3's ride (#865), %s", (_name, track) => {
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const plan = rideModel(track, table).plan!

  it('lands every storyboard beat on its second', () => {
    const want = track.ride === 'v2' ? track.rideV2!.beats!.map((b) => b.second) : []
    expect(plan.landed.length).toBe(want.length)
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
  })

  it("has the kit's elements: a station, two lift hills, airtime, a corkscrew and a helix", () => {
    const kinds = buildOceanRide().markers.map((m) => m.kind)
    for (const k of ['station', 'liftHill', 'airtimeHill', 'slowMotion', 'corkscrew', 'helix'] as const) expect(kinds).toContain(k)
    expect(kinds.filter((k) => k === 'liftHill')).toHaveLength(2)
  })

  it('drops at least 60° off the first lift', () => {
    let steepest = 0
    for (let i = 1; i < table.count && table.s[i] < table.length / 3; i++) {
      const ds = table.s[i] - table.s[i - 1]
      if (ds > 0) steepest = Math.max(steepest, Math.asin(Math.min(1, (table.y[i - 1] - table.y[i]) / ds)))
    }
    expect((steepest * 180) / Math.PI).toBeGreaterThanOrEqual(60)
  })

  it('splashes down at the surface into a glass tunnel that runs on under the water', () => {
    const [tunnel] = track.tunnels!
    expect(tunnel.glass).toBe(true)
    const dims = getTunnelDims(getTrackDimensions(track).trackScale)
    const fromS = distanceAtT(table, tunnel.from)
    const entry = table.y[Math.round((fromS / table.length) * (table.count - 1))]
    expect(entry).toBeGreaterThan(0)
    expect(entry).toBeLessThan(getTrackDimensions(track).eyeHeight)
    let deepest = Infinity
    for (let i = 0; i < table.count; i++) if (table.s[i] > fromS && table.s[i] < fromS + tunnel.length) deepest = Math.min(deepest, table.y[i])
    expect(deepest + dims.centreUp + dims.radius + dims.wall).toBeLessThan(0)
  })

  it('keeps its passes apart: no stretch comes within 40 units of another', () => {
    let closest = Infinity
    for (let i = 0; i < table.count; i += 8) {
      for (let j = i + 8; j < table.count; j += 8) {
        const along = Math.min(table.s[j] - table.s[i], table.length - (table.s[j] - table.s[i]))
        if (along < 300) continue
        closest = Math.min(closest, Math.hypot(table.x[i] - table.x[j], table.y[i] - table.y[j], table.z[i] - table.z[j]))
      }
    }
    expect(closest).toBeGreaterThan(40)
  })

  it('drags the fight run under the lagoon (#1376): the rider under the water for 120 units, out by 50 s (#2075), the seabed under the rails', () => {
    const { eyeHeight } = getTrackDimensions(track)
    const ground = createHeightFunction('ocean', sampleTrackPath((t) => curve.getPointAt(t)))
    // The last stretch with the rider's eye under the sea, past the glass tunnel (the first half of the ride).
    let from = -1
    let to = -1
    for (let i = 0; i < table.count; i++) {
      const under = table.y[i] + eyeHeight < 0
      if (under && from < 0) from = i
      if (!under && from >= 0) {
        to = i - 1
        if (table.s[from] < table.length / 2) from = -1
        else break
      }
    }
    expect(from).toBeGreaterThan(0)
    expect(table.s[to] - table.s[from]).toBeGreaterThan(120)
    for (let i = from; i <= to; i++) expect(ground(table.x[i], table.z[i])).toBeLessThan(table.y[i] - eyeHeight)
  })

  it("names the dive as track data (`dragUnder`, #1376): from the fight run's plunge to the climb out, at depth", () => {
    const span = track.dragUnder!
    const from = distanceAtT(table, span.from)
    const to = distanceAtT(table, span.to)
    expect(to - from).toBeGreaterThan(120)
    // The plunge starts over the sea; by the climb out the rails are deep under it.
    expect(curve.getPointAt(span.from).y).toBeGreaterThan(0)
    expect(curve.getPointAt(span.to).y).toBeLessThan(-10)
  })
})

describe("level 3's sea arch (#865)", () => {
  const track = shippedLevel('level3').track
  const table = buildArcTable(createTrackCurve(track))
  const { eyeHeight } = getTrackDimensions(track)
  const arch = SHIPPED_ARCH

  it('stands across the corkscrew, the rails threading it with the crown a near miss over the car', () => {
    let nearest = Infinity
    let threads = false
    for (let i = 0; i < table.count; i++) {
      nearest = Math.min(nearest, seaArchClearance(arch, { x: table.x[i], y: table.y[i], z: table.z[i] }))
      if (Math.hypot(table.x[i] - arch.x, table.z[i] - arch.z) < 5) threads = true
    }
    expect(threads).toBe(true)
    expect(nearest).toBeGreaterThan(2 * eyeHeight)
    expect(nearest).toBeLessThan(5 * eyeHeight)
  })

  it('stands in the sea on legs whose ends are under the water', () => {
    const curve = createTrackCurve(OCEAN_TRACK)
    const ground = createHeightFunction('ocean', sampleTrackPath((t) => curve.getPointAt(t)))
    const { radius, centreY } = seaArchShape(OCEAN_SEA_ARCH)
    expect(centreY - radius * Math.sin(ARCH_LEG_ANGLE)).toBeLessThan(-10)
    for (const side of [-1, 1]) {
      const across = side * radius * Math.cos(ARCH_LEG_ANGLE)
      const x = arch.x + across * Math.cos(arch.heading)
      const z = arch.z - across * Math.sin(arch.heading)
      expect(ground(x, z)).toBeLessThan(centreY - radius * Math.sin(ARCH_LEG_ANGLE))
    }
  })
})
