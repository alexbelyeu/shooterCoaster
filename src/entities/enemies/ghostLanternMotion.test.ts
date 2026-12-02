import { describe, expect, it } from 'vitest'
import { FLARE, LUNGE, SETTLE, flameScale, flareAt, lungeAt, lungeReach, restPhase, settleAt } from './ghostLanternMotion.hot'

describe('ghost lantern motion', () => {
  it('flares through the tell before it lunges, and rests between lunges', () => {
    expect(flareAt(0, 0)).toBe(0)
    expect(lungeAt(LUNGE.tell / 2, 0)).toBe(0)
    expect(flareAt(LUNGE.tell / 2, 0)).toBeGreaterThan(0.3)
    expect(flareAt(LUNGE.tell, 0)).toBe(1)
    const rest = LUNGE.tell + LUNGE.out + LUNGE.back + 0.1
    expect(rest).toBeLessThan(LUNGE.period)
    expect(flareAt(rest, 0)).toBe(0)
    expect(lungeAt(rest, 0)).toBe(0)
  })

  it('darts out fast and drifts back slowly', () => {
    expect(lungeAt(LUNGE.tell + LUNGE.out / 2, 0)).toBeGreaterThan(0.7)
    expect(lungeAt(LUNGE.tell + LUNGE.out, 0)).toBe(1)
    expect(lungeAt(LUNGE.tell + LUNGE.out + LUNGE.back / 2, 0)).toBeCloseTo(0.5, 5)
    // Continuous over the period's seam and with its phase
    expect(lungeAt(LUNGE.period - 0.001, 0)).toBe(0)
    expect(lungeAt(LUNGE.tell + LUNGE.out - 1.3, 1.3)).toBe(1)
  })

  it('closes part of the way to the rider, never nearer than its keep distance', () => {
    expect(lungeReach(LUNGE.keep)).toBe(0)
    expect(lungeReach(100)).toBe(0)
    expect(lungeReach(400)).toBeCloseTo((400 - LUNGE.keep) * LUNGE.share)
    expect(lungeReach(5000)).toBe(LUNGE.max)
    let nearest = Infinity
    for (let d = LUNGE.keep; d < 3000; d += 10) nearest = Math.min(nearest, d - lungeReach(d))
    expect(nearest).toBe(LUNGE.keep)
  })

  it('swells the flame at the flare and keeps it flickering about 1 at rest', () => {
    const rest = LUNGE.tell + LUNGE.out + LUNGE.back + 0.5
    let lo = Infinity
    let hi = 0
    for (let t = rest; t < LUNGE.period; t += 0.01) {
      lo = Math.min(lo, flameScale(t, t, 0))
      hi = Math.max(hi, flameScale(t, t, 0))
    }
    expect(lo).toBeGreaterThan(0.8)
    expect(hi).toBeLessThan(1.2)
    expect(flameScale(LUNGE.tell, LUNGE.tell, 0)).toBeGreaterThan(FLARE.peak * 0.8)
  })

  it('starts its clock at rest when it arrives, and eases its sway in (#1449)', () => {
    let worst = 0
    for (let u = 0; u < 1; u += 0.01) {
      const phase = restPhase(u)
      // The first SETTLE s on its clock: no tell, no lunge.
      for (let t = 0; t <= SETTLE; t += 0.01) worst = Math.max(worst, lungeAt(t, phase), flareAt(t, phase))
    }
    expect(worst).toBe(0)
    expect(settleAt(0)).toBe(0)
    expect(settleAt(SETTLE / 2)).toBeCloseTo(0.5, 5)
    expect(settleAt(SETTLE)).toBe(1)
    // A small step in the first frames after it arrives: under 10% of the sway per 1/60 s.
    let step = 0
    for (let t = 0; t < SETTLE; t += 1 / 60) step = Math.max(step, settleAt(t + 1 / 60) - settleAt(t))
    expect(step).toBeLessThan(0.1)
  })
})
