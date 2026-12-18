import { describe, expect, it } from 'vitest'
import { BLIMP_HATCH, BLIMP_HATCH_DOORS, BLIMP_WEAVE, hatchShut, hatchSwing, hatchTell, towStage, waitsForTow, weaveAcross, weaveUp } from './blimpMotion.hot'
import { BLIMP_CRIPPLED as C, crippledDrop, crippledPitch } from './blimpTow.hot'

describe('the Golden Blimp fights back (#1059)', () => {
  it('weaves from where it arrives, within its half-widths', () => {
    expect(weaveAcross(0)).toBe(0)
    expect(weaveUp(0)).toBe(0)
    let across = 0
    for (let t = 0; t < 20; t += 0.1) across = Math.max(across, Math.abs(weaveAcross(t)))
    expect(across).toBeGreaterThan(0.9 * BLIMP_WEAVE.across)
    expect(across).toBeLessThanOrEqual(BLIMP_WEAVE.across)
  })

  it('opens the hatch at once, then shuts it between windows', () => {
    expect(hatchShut(0)).toBe(false)
    expect(hatchShut(BLIMP_HATCH.openS - 0.01)).toBe(false)
    expect(hatchShut(BLIMP_HATCH.openS + 0.01)).toBe(true)
    expect(hatchShut(BLIMP_HATCH.period + 0.01)).toBe(false)
  })

  it('swings its doors open in the tell before each window and slams them after (#1889)', () => {
    const { openS, period } = BLIMP_HATCH
    const { tell, slam } = BLIMP_HATCH_DOORS
    // The tell and the slam both fit in the shut gap, so the doors are shut between them.
    expect(tell + slam).toBeLessThan(period - openS)
    expect(hatchSwing(-1)).toBe(0)
    expect(hatchSwing(0)).toBe(1)
    expect(hatchSwing(openS - 0.01)).toBe(1)
    expect(hatchSwing(openS + slam / 2)).toBeCloseTo(0.5)
    expect(hatchSwing(openS + slam + 0.01)).toBe(0)
    expect(hatchSwing(period - tell / 2)).toBeCloseTo(0.5)
    expect(hatchSwing(period + 0.01)).toBe(1)
    expect(hatchTell(openS + slam + 0.01)).toBe(false)
    expect(hatchTell(period - tell / 2)).toBe(true)
    expect(hatchTell(0.1)).toBe(false)
    expect(hatchTell(-0.1)).toBe(false)
  })
})

describe('the Golden Blimp carries the car over the tow (#1426)', () => {
  const tow = { from: 0.87, to: 0.94 }

  it('tells "Hold on!" short of the tow, carries the car over it and lets go at its end', () => {
    expect(towStage(0.8, tow.from, tow.to, 0.02)).toBe('before')
    expect(towStage(0.86, tow.from, tow.to, 0.02)).toBe('holdOn')
    expect(towStage(0.87, tow.from, tow.to, 0.02)).toBe('carried')
    expect(towStage(0.93, tow.from, tow.to, 0.02)).toBe('carried')
    expect(towStage(0.94, tow.from, tow.to, 0.02)).toBe('after')
  })

  it('waits for the tow only when it arrives near it, so a blimp summoned from the station can still be beaten', () => {
    expect(waitsForTow(0.79, tow.from, tow.to, 0.16)).toBe(true)
    expect(waitsForTow(0.9, tow.from, tow.to, 0.16)).toBe(true)
    expect(waitsForTow(0.02, tow.from, tow.to, 0.16)).toBe(false)
    expect(waitsForTow(0.95, tow.from, tow.to, 0.16)).toBe(false)
  })
})

describe('a Blimp beaten on the cable (16 Dec)', () => {
  it('goes down at once: lurches, keeps sinking to its drop and never past it, its nose going over', () => {
    expect(crippledDrop(0)).toBe(0)
    expect(crippledDrop(0.2)).toBeGreaterThan(C.lurch * 0.5)
    expect(crippledDrop(C.lurchSeconds)).toBeCloseTo(C.lurch, 5)
    let last = crippledDrop(C.lurchSeconds)
    for (const t of [1, 2, 4, 8]) {
      const d = crippledDrop(t)
      expect(d).toBeGreaterThan(last)
      expect(d).toBeLessThan(C.drop)
      last = d
    }
    expect(crippledPitch(0)).toBe(0)
    expect(crippledPitch(0.3)).toBeGreaterThan(0.15)
    expect(crippledPitch(C.pitchSeconds)).toBeCloseTo(C.pitch, 5)
    expect(crippledPitch(10)).toBeCloseTo(C.pitch, 5)
  })
})
