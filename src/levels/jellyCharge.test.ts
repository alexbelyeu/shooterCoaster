import { describe, expect, it } from 'vitest'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { SCORE_VALUES } from '@/levels/scoring'
import { FULL_CHARGE, JELLY_CHARGE, bellSwell, chargeJelly, createJellyCharge, jellyChargeBonus, jellyWorth, leftCharged } from './jellyCharge'

const base = SCORE_VALUES.jellyfish

describe('Charge the Jelly (#1374)', () => {
  it("pops a jelly on the third hit at four times its base, and pays half its base for one left short of it", () => {
    expect([1, 2, 3].map((c) => jellyWorth(base, c))).toEqual([base / 2, base / 2, 4 * base])
    const j = createJellyCharge()
    expect([chargeJelly(j, 1), chargeJelly(j, 1.3), chargeJelly(j, 1.6)]).toEqual(['charged', 'charged', 'popped'])
    expect(j.charge).toBe(FULL_CHARGE)
    expect(jellyWorth(base, j.charge)).toBe(base * 4)
  })

  it('bursts a charged jelly left a window with no next hit; an untouched or a popped one never', () => {
    const j = createJellyCharge()
    expect(leftCharged(j, 50)).toBe(false)
    chargeJelly(j, 10)
    expect(leftCharged(j, 10 + JELLY_CHARGE.window - 0.01)).toBe(false)
    expect(leftCharged(j, 10 + JELLY_CHARGE.window + 0.01)).toBe(true)
    // A next hit inside the window holds it: the window runs from that hit.
    chargeJelly(j, 10.8)
    expect(leftCharged(j, 11.5)).toBe(false)
    expect(leftCharged(j, 10.81 + JELLY_CHARGE.window)).toBe(true)
    chargeJelly(j, 11.5)
    expect(leftCharged(j, 50)).toBe(false)
  })

  it('pops one jelly for each shot of a rider landing one a second (#3070), and pays a shot more on one held to full charge', () => {
    expect(JELLY_CHARGE.window).toBeLessThan(1)
    expect(jellyWorth(base, FULL_CHARGE) / FULL_CHARGE).toBeGreaterThan(jellyWorth(base, 1))
  })

  it('swells the bell a size per charge, with a pulse that fades after each hit', () => {
    const j = createJellyCharge()
    expect(bellSwell(j, 3)).toBe(1)
    chargeJelly(j, 3)
    expect(bellSwell(j, 3)).toBeCloseTo(1 + JELLY_CHARGE.swell + JELLY_CHARGE.pulse)
    expect(bellSwell(j, 3 + JELLY_CHARGE.pulseS)).toBeCloseTo(1 + JELLY_CHARGE.swell)
    chargeJelly(j, 4)
    expect(bellSwell(j, 5)).toBeCloseTo(1 + 2 * JELLY_CHARGE.swell)
  })

  it("charges level 3's jellyfish only, and maxScore holds every one popped at full charge", () => {
    expect(getAllLevels().filter((l) => l.jellyCharge).map((l) => l.id)).toEqual(['level3'])
    const level3 = getLevelConfig('level3')!
    const jellies = level3.enemies.reduce((n, w) => n + (w.type === 'jellyfish' ? w.count : 0), 0)
    expect(jellyChargeBonus(level3.enemies)).toBe(jellies * 3 * base)
  })
})
