import { describe, expect, it } from 'vitest'
import { BALLOON_FLIGHT, balloonEscaped, balloonLift, balloonSway, stringSwing, stringTwist } from './balloonMotion.hot'

describe('balloon flight (#1059)', () => {
  it('settles without a jump and sways within its half-width either side', () => {
    expect(balloonSway(0, 1.2)).toBeCloseTo(0)
    let widest = 0
    for (let t = 0; t < 10; t += 0.05) widest = Math.max(widest, Math.abs(balloonSway(t, 1.2)))
    expect(widest).toBeGreaterThan(BALLOON_FLIGHT.sway)
    expect(widest).toBeLessThanOrEqual(2 * BALLOON_FLIGHT.sway)
  })

  it('lingers, then climbs away and escapes, unscored', () => {
    const { linger, flyOff } = BALLOON_FLIGHT
    expect(balloonLift(linger)).toBe(0)
    expect(balloonLift(linger + 1)).toBeGreaterThan(0)
    expect(balloonLift(linger + flyOff)).toBeGreaterThan(400)
    expect(balloonEscaped(linger + flyOff - 0.01)).toBe(false)
    expect(balloonEscaped(linger + flyOff)).toBe(true)
  })

  it('swings and twists its string from the knot, never flung out sideways (#1342)', () => {
    let swing = 0
    let twist = 0
    for (let t = 0; t < 30; t += 0.05) {
      swing = Math.max(swing, Math.abs(stringSwing(t, 2.1)))
      twist = Math.max(twist, Math.abs(stringTwist(t, 2.1)))
    }
    expect(swing).toBeGreaterThan(0.1)
    expect(swing).toBeLessThanOrEqual(0.21)
    expect(twist).toBeGreaterThan(0.3)
  })
})
