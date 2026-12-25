import { describe, expect, it } from 'vitest'
import { ASH_STORM, strikeIndex, strikeLight } from './ashStorm.hot'

const STEP = 0.01
const samples = Array.from({ length: 12000 }, (_, i) => ({ t: i * STEP, light: strikeLight(i * STEP) }))

describe('the ash storm (#2620)', () => {
  it('never strikes twice within 2 s', () => {
    const strikes = samples.filter((s, i) => i > 0 && s.light > 0 && samples[i - 1].light === 0).map((s) => s.t)
    expect(strikes.length).toBeGreaterThan(30)
    for (let i = 1; i < strikes.length; i++) expect(strikes[i] - strikes[i - 1]).toBeGreaterThan(2)
  })

  it('swells and fades with no jump, dark again before the next strike', () => {
    for (let i = 1; i < samples.length; i++) {
      expect(Math.abs(samples[i].light - samples[i - 1].light)).toBeLessThan(0.15)
      if (strikeIndex(samples[i].t) !== strikeIndex(samples[i - 1].t)) expect(samples[i - 1].light).toBe(0)
    }
    expect(Math.max(...samples.map((s) => s.light))).toBeGreaterThan(0.9)
    expect(ASH_STORM.jitter + ASH_STORM.rise + ASH_STORM.fade).toBeLessThan(ASH_STORM.every)
  })
})
