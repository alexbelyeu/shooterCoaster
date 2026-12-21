import { describe, expect, it } from 'vitest'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { SCORE_VALUES } from '@/levels/scoring'
import { SEA_DIVE } from '@/entities/enemies/seaDive.hot'
import { FULL_CHARGE, JELLY_CHARGE, bellSwell, chargeJelly, chargedDive, createJellyCharge, jellyChargeBonus, jellyWorth } from './jellyCharge'

const base = SCORE_VALUES.jellyfish

describe('Charge the Jelly (#1374)', () => {
  it("doubles a jelly's worth with each charge and pops the third hit at four times its base", () => {
    expect([0, 1, 2, 3].map((c) => jellyWorth(base, c))).toEqual([base, 2 * base, 4 * base, 4 * base])
    const j = createJellyCharge()
    expect([chargeJelly(j, 1), chargeJelly(j, 1.3), chargeJelly(j, 1.6)]).toEqual(['charged', 'charged', 'popped'])
    expect(j.charge).toBe(FULL_CHARGE)
    expect(jellyWorth(base, j.charge)).toBe(base * 4)
  })

  it('dives a charged jelly a second after its last hit with no next one; an uncharged one is left to its sea dive', () => {
    const j = createJellyCharge()
    expect(chargedDive(j, 50, SEA_DIVE.diveS)).toBe(0)
    chargeJelly(j, 10)
    expect(chargedDive(j, 10 + JELLY_CHARGE.window, SEA_DIVE.diveS)).toBe(0)
    expect(chargedDive(j, 10 + JELLY_CHARGE.window + SEA_DIVE.diveS / 2, SEA_DIVE.diveS)).toBeCloseTo(0.5)
    // A next hit inside the window holds it up: the window runs from that hit.
    chargeJelly(j, 10.9)
    expect(chargedDive(j, 11.5, SEA_DIVE.diveS)).toBe(0)
    expect(chargedDive(j, 10.9 + JELLY_CHARGE.window + SEA_DIVE.diveS, SEA_DIVE.diveS)).toBeCloseTo(1)
  })

  it('scores nothing for a dive: a jelly gone under before its third hit was never popped', () => {
    const j = createJellyCharge()
    chargeJelly(j, 5)
    chargeJelly(j, 5.4)
    const gone = 5.4 + JELLY_CHARGE.window + SEA_DIVE.diveS + 0.01
    expect(chargedDive(j, gone, SEA_DIVE.diveS)).toBeGreaterThanOrEqual(1)
    expect(j.charge).toBeLessThan(FULL_CHARGE)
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
