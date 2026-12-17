import { describe, expect, it } from 'vitest'
import { TOW_JOLT, TOW_SETTLE, towJolt, towSettle } from './towCatch.hot'

describe('towJolt (#1888)', () => {
  const samples = Array.from({ length: 401 }, (_, i) => towJolt(i / 1000))

  it('is still before the catch and from its end on', () => {
    expect(towJolt(-1)).toBe(0)
    expect(towJolt(0)).toBe(0)
    expect(towJolt(TOW_JOLT.seconds)).toBe(0)
    expect(towJolt(5)).toBe(0)
  })

  it('drops the car hard at once, then springs it back up past its seat', () => {
    const peak = Math.max(...samples)
    expect(peak).toBeGreaterThan(0.7)
    expect(peak).toBeLessThanOrEqual(1)
    expect(samples.indexOf(peak) / 1000).toBeLessThan(0.1)
    expect(Math.min(...samples)).toBeLessThan(-0.02)
  })

  it('eases out to nothing under 0.4 s, with no step at its end', () => {
    expect(TOW_JOLT.seconds).toBeLessThan(0.41)
    expect(Math.abs(towJolt(TOW_JOLT.seconds - 0.005))).toBeLessThan(0.01)
    for (let i = 1; i < samples.length; i++) expect(Math.abs(samples[i] - samples[i - 1])).toBeLessThan(0.05)
  })
})

describe('towSettle (#1890)', () => {
  it('settles the car onto the rails with a short, shallower jolt, still by its seconds', () => {
    const samples = Array.from({ length: 301 }, (_, i) => towSettle(i / 1000))
    expect(towSettle(-1)).toBe(0)
    expect(towSettle(0)).toBe(0)
    expect(towSettle(TOW_SETTLE.seconds)).toBe(0)
    const deepest = Math.max(...samples) * TOW_JOLT.depth
    expect(deepest).toBeGreaterThan(0.8 * TOW_SETTLE.depth)
    expect(deepest).toBeLessThanOrEqual(TOW_SETTLE.depth + 1e-9)
    expect(TOW_SETTLE.depth).toBeLessThan(TOW_JOLT.depth)
  })
})
