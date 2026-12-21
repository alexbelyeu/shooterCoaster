import { describe, expect, it } from 'vitest'
import { STRIKE_HOLD, lightningAt, strikeAt, strikeLight } from './stormLightning'

/** The ride review's flicker spike (`scripts/flicker.mjs`): a jump this big in luma between probes this far apart, back within this. */
const FLICKER_JUMP = 18
const FLICKER_STEP_S = 0.5
const FLICKER_RETURN = 6

describe("the storm's lightning (#2100)", () => {
  const strikes = Array.from({ length: 200 }, (_, n) => strikeAt(n))

  it('strikes every 1.9 to 2.9 s', () => {
    for (let n = 1; n < strikes.length; n++) {
      const gap = strikes[n] - strikes[n - 1]
      expect(gap).toBeGreaterThan(1.9)
      expect(gap).toBeLessThan(2.9)
    }
  })

  it('cracks on, holds and fades, never past full', () => {
    expect(strikeLight(-0.01)).toBe(0)
    expect(strikeLight(STRIKE_HOLD / 2)).toBe(1)
    expect(strikeLight(3)).toBeLessThan(0.05)
    const out = { level: 0, bearing: 0 }
    for (let t = 0; t < 60; t += 0.01) {
      lightningAt(t, out)
      expect(out.level).toBeGreaterThanOrEqual(0)
      expect(out.level).toBeLessThanOrEqual(1)
    }
  })

  it("never pops on and off between two of the ride review's flicker probes", () => {
    // A frame lit `FLICKER_JUMP` brighter than the probe before it, by a flash at full that lights the screen `full` luma,
    // must not be back within `FLICKER_RETURN` of it at the next probe.
    const full = 60
    const out = { level: 0, bearing: 0 }
    const at = (t: number) => full * lightningAt(t, out).level
    for (let t = FLICKER_STEP_S; t < 120; t += 0.02) {
      const before = at(t - FLICKER_STEP_S)
      if (at(t) - before < FLICKER_JUMP) continue
      expect(Math.abs(at(t + FLICKER_STEP_S) - before)).toBeGreaterThan(FLICKER_RETURN)
    }
  })
})
