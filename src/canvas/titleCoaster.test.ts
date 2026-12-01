import { describe, expect, it } from 'vitest'
import { CAR_SPACING, CARS, createTitleRide, trainSpeed } from './titleCoaster'
import { TRACK_RADIUS } from './titleCoaster.hot'
import type { Vec3 } from './titleCamera.hot'

const ride = createTitleRide()
const p: Vec3 = [0, 0, 0]

describe('title coaster', () => {
  it('closes its loop', () => {
    const a = ride.curve.getPointAt(0).clone()
    const b = ride.curve.getPointAt(1)
    expect(a.distanceTo(b)).toBeLessThan(1e-6)
  })

  it('clears the tents (to r 138) by half a car, the camera orbit and the ground', () => {
    for (let d = 0; d < ride.table.length; d += 2) {
      ride.pointAt(d, p)
      const r = Math.hypot(p[0], p[2])
      expect(r).toBeGreaterThan(144)
      expect(r).toBeLessThan(170)
      expect(p[1]).toBeGreaterThan(7)
    }
    expect(TRACK_RADIUS).toBeLessThan(180)
  })

  it('runs under the Ferris wheel (hub 90 at x 50, plane z -75): a car under a gondola hanging 14.5 below the rim, outside the legs', () => {
    for (let d = 0; d < ride.table.length; d += 0.5) {
      ride.pointAt(d, p)
      if (Math.abs(p[2] + 75) > 10 || p[0] < 0) continue
      const dx = Math.max(0, Math.abs(p[0] - 50) - 4)
      expect(p[1] + 5 + 14.5 + 3).toBeLessThan(90 - Math.sqrt(Math.max(0, 80 * 80 - dx * dx)))
      expect(p[0]).toBeGreaterThan(78 - 28 * (p[1] / 90) + 10)
    }
  })

  it('is slow over the crests and fast in the dips', () => {
    expect(trainSpeed(40, 40)).toBeLessThan(trainSpeed(10, 40))
    expect(ride.lapS).toBeGreaterThan(20)
    expect(ride.lapS).toBeLessThan(60)
  })

  it('moves the train forward continuously, across laps', () => {
    let prev = ride.leadDistance(0)
    for (let t = 1 / 60; t < ride.lapS * 2.5; t += 1 / 60) {
      const d = ride.leadDistance(t)
      expect(d).toBeGreaterThan(prev)
      expect(d - prev).toBeLessThan(1)
      prev = d
    }
  })

  it('keeps the train shorter than a hill', () => {
    expect(CARS * CAR_SPACING).toBeLessThan(ride.table.length / 10)
  })
})
