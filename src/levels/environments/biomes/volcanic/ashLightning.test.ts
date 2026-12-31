import { describe, expect, it } from 'vitest'
import { sheetLevel } from '../../shared/sheetLightning.hot'
import { ASH_LIGHTNING, ashSheet } from './ashLightning'

describe('the lightning in the ash (level5 by night, #3191)', () => {
  it('swells and dies, never a blink', () => {
    for (const sheet of ASH_LIGHTNING) {
      const { from, life } = sheet
      expect([sheetLevel(sheet, from), sheetLevel(sheet, from + life / 2)]).toEqual([0, 1])
      expect(sheetLevel(sheet, from + life)).toBeCloseTo(0)
      for (let t = from - 0.1; t < from + life; t += 0.1) expect(Math.abs(sheetLevel(sheet, t + 0.1) - sheetLevel(sheet, t))).toBeLessThan(0.2)
    }
  })

  it('draws the light and its bolts as one mesh, black at the edge', () => {
    const sheet = ashSheet()
    const { position, color } = sheet.attributes
    let bolts = 0
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getY(i))
      expect(r).toBeLessThan(1.001)
      if (r > 0.999) expect(color.getZ(i)).toBeCloseTo(0)
      if (color.getX(i) === 1) bolts++
    }
    expect(bolts).toBeGreaterThan(0)
  })
})
