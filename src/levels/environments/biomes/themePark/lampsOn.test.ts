import { describe, expect, it } from 'vitest'
import { CAROUSEL, SWING, beamsLit, carouselLit, lampReach, swingLit } from './lampsOn.hot'
import { PARK_LEVEL_TRACK } from './parkLevel'
import { LIFT_RIDES, RIDES } from './parkSpec'
import { createTrackCurve } from '@/track/curves/createTrackCurve'

describe("the Night Ride's lamps coming on (#3240)", () => {
  it('reach the great carousel from the station as it starts to light', () => {
    const station = createTrackCurve(PARK_LEVEL_TRACK).getPointAt(0)
    const away = Math.hypot(LIFT_RIDES[0].x - station.x, LIFT_RIDES[0].z - station.z)
    expect(Math.abs(CAROUSEL.from - away)).toBeLessThan(LIFT_RIDES[0].radius)
    expect(lampReach(CAROUSEL.at)).toBe(CAROUSEL.from)
    expect(carouselLit(CAROUSEL.at)).toBe(0)
  })

  it('start dark and only ever spread', () => {
    expect(lampReach(0)).toBe(0)
    for (let t = 0; t < 20; t += 0.1) expect(lampReach(t + 0.1)).toBeGreaterThan(lampReach(t))
  })

  it('light the carousel over half a second or more, not in a flash, and leave it lit', () => {
    expect(carouselLit(CAROUSEL.at + 0.5)).toBeLessThan(1)
    expect(carouselLit(60)).toBe(1)
  })
})

describe('the giant swing lighting up ahead (#3406)', () => {
  it('starts well before the rider is under it, and not in a flash', () => {
    const swing = RIDES.find((r) => r.kind === 'giantSwing')!
    const curve = createTrackCurve(PARK_LEVEL_TRACK)
    // Where the ride reviews have the car at 20.0 s and 24.0 s.
    const away = (at: number) => Math.hypot(swing.x - curve.getPointAt(at).x, swing.z - curve.getPointAt(at).z)
    expect(away(0.402)).toBeGreaterThan(swing.radius * 2)
    expect(away(0.507)).toBeLessThan(away(0.402))
    expect(swingLit(SWING.at)).toBe(0)
    expect(swingLit(SWING.at + 0.5)).toBeLessThan(1)
    expect(swingLit(60)).toBe(1)
  })

  it('puts its searchlights out once the rider is through, long before the Golden Blimp', () => {
    expect(beamsLit(22)).toBe(1)
    expect(beamsLit(SWING.beamsOut)).toBe(0)
    expect(beamsLit(40)).toBe(0)
  })
})
