import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { getTunnelDims, withTunnels } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { FLOAT, FLOAT_COUNT, RESCUE_LENGTH, isFreed, rescueSite, type Point3 } from './whaleRescue'
import { SWIM, floatsOpen, rescuePose, type WhaleRescuePose } from './whaleRescue.hot'

const level = shippedLevels().find((l) => l.id === 'level3')!
const curve = createTrackCurve(level.track)
const { trackScale } = getTrackDimensions(level.track)
const table = withTunnels(buildArcTable(curve), level.track.tunnels, trackScale)
const spec = level.mechanics!.whaleRescue!
const site = rescueSite(table, spec)!
const pose: WhaleRescuePose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, netDrop: 0, visible: false }
const L = RESCUE_LENGTH

/** Plan distance from `p` to the nearest track sample, and that sample's height. */
function nearestTrack(p: { x: number; z: number }) {
  let best = Infinity
  let y = 0
  for (let i = 0; i < table.count; i += 2) {
    const d = Math.hypot(table.x[i] - p.x, table.z[i] - p.z)
    if (d < best) [best, y] = [d, table.y[i]]
  }
  return { d: best, y }
}

describe('Free the Whale (#1380)', () => {
  it('is level 3\'s, beside its glass tunnel: none on a track without one', () => {
    expect(spec).toBeDefined()
    expect(site).not.toBeNull()
    expect(rescueSite({ ...table, tunnels: undefined }, spec)).toBeNull()
    expect(rescueSite(table, spec)).toEqual(site)
  })

  it('hangs in the tunnel\'s 13-18 s, clear of the glass, under the sea and over the seabed', () => {
    const speeds = rideModel(level.track, table)
    const profile = rideProfile(table, speeds, 20)
    const span = table.tunnels!.find((t) => t.glass)!
    const atS = span.fromS + spec.at * (span.toS - span.fromS)
    expect(riddenBetween(profile, 0, 13)).toBeLessThan(atS)
    expect(riddenBetween(profile, 0, 18)).toBeGreaterThan(atS)
    const reach = getTunnelDims(trackScale).radius + getTunnelDims(trackScale).wall
    // Flippers span ±0.36 of its length: the nearest track (any of it, not just the tunnel) is past their tips and the glass.
    expect(nearestTrack(site).d).toBeGreaterThan(0.36 * L + reach)
    expect(site.y + 0.13 * L).toBeLessThan(-2)
    const ground = createHeightFunction('ocean', sampleTrackPath((t) => curve.getPointAt(t)))
    for (const [dx, dz] of [[0, 0], [site.dirX, site.dirZ], [-site.dirX, -site.dirZ]]) {
      expect(ground(site.x + dx * L * 0.5, site.z + dz * L * 0.5)).toBeLessThan(site.y - 0.13 * L)
    }
  })

  it('has four floats on the side toward the track, no two inside one aim circle from the car', () => {
    expect(site.floats).toHaveLength(FLOAT_COUNT)
    const toTrack = (p: Point3) => (p.x - site.x) * site.inX + (p.z - site.z) * site.inZ
    const near = nearestTrack(site)
    let tightest = Infinity
    site.floats.forEach((a, i) => {
      expect(toTrack(a)).toBeGreaterThan(0.1 * L)
      expect(nearestTrack(a).d).toBeGreaterThan(FLOAT.hitRadius + getTunnelDims(trackScale).radius)
      expect(a.y).toBeLessThan(-FLOAT.radius)
      site.floats.slice(i + 1).forEach((b) => {
        // Seen from the nearest point of the track (the closest the car gets), the angle between two floats.
        const eye = { x: site.x + site.inX * near.d, y: near.y + 6, z: site.z + site.inZ * near.d }
        const va = [a.x - eye.x, a.y - eye.y, a.z - eye.z]
        const vb = [b.x - eye.x, b.y - eye.y, b.z - eye.z]
        const dot = va.reduce((s, v, k) => s + v * vb[k], 0) / Math.hypot(...va) / Math.hypot(...vb)
        tightest = Math.min(tightest, Math.acos(dot))
        expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(3 * FLOAT.hitRadius)
      })
    })
    // 0.1 rad is ~70 px on a 720 px, 60° view, past the touch aim circle's 44 px radius.
    expect(tightest).toBeGreaterThan(0.1)
  })

  it('is freed only by all four floats, shot while the car is in the tunnel', () => {
    expect([0, 1, 2, 3].map(isFreed)).toEqual([false, false, false, false])
    expect(isFreed(FLOAT_COUNT)).toBe(true)
    const span = table.tunnels!.find((t) => t.glass)!
    expect([site.openS, site.closeS]).toEqual([span.fromS, span.toS])
    // Not from the start of the run, above the water, where they sit ~20 under the surface.
    expect(floatsOpen(site, 0)).toBe(false)
    expect(floatsOpen(site, site.openS - 1)).toBe(false)
    expect(floatsOpen(site, site.openS)).toBe(true)
    expect(floatsOpen(site, site.closeS - 1)).toBe(true)
    expect(floatsOpen(site, site.closeS)).toBe(false)
  })

  it('struggles in place while netted, then drops the net, swims off away from the track and up, and is gone', () => {
    for (const time of [0, 1.3, 7]) {
      rescuePose(site, -1, time, pose)
      expect([pose.x, pose.y, pose.z, pose.netDrop, pose.visible]).toEqual([site.x, site.y, site.z, 0, true])
    }
    rescuePose(site, SWIM.netS, 0, pose)
    expect(pose.netDrop).toBeCloseTo(SWIM.netFall)
    let last = nearestTrack(site).d
    for (let age = 1; age < SWIM.seconds; age += 1) {
      rescuePose(site, age, 0, pose)
      const d = nearestTrack(pose).d
      expect(d).toBeGreaterThan(last)
      last = d
      expect(pose.y).toBeGreaterThan(site.y)
      expect(pose.y + 0.13 * L).toBeLessThan(0)
      expect(pose.visible).toBe(true)
    }
    expect(rescuePose(site, SWIM.seconds, 0, pose).visible).toBe(false)
  })
})
