import { describe, expect, it } from 'vitest'
import { BEAT, TELL, tellAt, turnToward, wingBeat } from './mantaGlide.hot'

describe('sky manta motion (#1344)', () => {
  it('rears once a period, smoothly, and glides the rest of it', () => {
    const samples: number[] = []
    for (let t = 0; t < TELL.period * 3; t += 0.01) samples.push(tellAt(t, 0.2))
    const share = samples.filter((v) => v > 0).length / samples.length
    expect(share).toBeGreaterThan(TELL.show / TELL.period - 0.02)
    expect(share).toBeLessThan(TELL.show / TELL.period + 0.02)
    expect(Math.max(...samples)).toBeGreaterThan(0.99)
    expect(Math.min(...samples)).toBe(0)
    // Its peak is halfway through the rear, and a negative time (a phase before the clock) still lands in the period.
    expect(tellAt(TELL.show / 2, 0)).toBeCloseTo(1)
    expect(tellAt(-TELL.period + TELL.show / 2, 0)).toBeCloseTo(1)
  })

  it('beats both ways by its swing, a beat every 1 / rate seconds', () => {
    expect(wingBeat(0.25 / BEAT.rate, 0)).toBeCloseTo(BEAT.swing)
    expect(wingBeat(0.75 / BEAT.rate, 0)).toBeCloseTo(-BEAT.swing)
    expect(wingBeat(1 / BEAT.rate + 0.3, 0.7)).toBeCloseTo(wingBeat(0.3, 0.7))
  })

  it('turns the short way round', () => {
    expect(turnToward(3, -3, 1)).toBeCloseTo(3 + (2 * Math.PI - 6))
    expect(turnToward(0, 1, 0.5)).toBeCloseTo(0.5)
    expect(turnToward(0.4, 0.4 + 2 * Math.PI, 1)).toBeCloseTo(0.4)
  })
})
