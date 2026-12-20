import { describe, expect, it } from 'vitest'
import { foliageTint, frondLeaf } from './foliage'

describe('foliageTint', () => {
  it('lights the sun side warm and the shade side cool and darker', () => {
    const [sr, sg, sb] = foliageTint(1)
    const [dr, dg, db] = foliageTint(-1)
    expect(sr / sb).toBeGreaterThan(1.3)
    expect(dr / db).toBeLessThan(0.8)
    expect(dr + dg + db).toBeLessThan((sr + sg + sb) * 0.7)
  })

  it('changes smoothly with the normal, no band', () => {
    let prev = foliageTint(-1)
    for (let ny = -0.95; ny <= 1; ny += 0.05) {
      const t = foliageTint(ny)
      for (let c = 0; c < 3; c++) expect(Math.abs(t[c] - prev[c])).toBeLessThan(0.06)
      prev = t
    }
  })
})

describe('frondLeaf', () => {
  it('keeps the rib and cuts gaps between leaflets up close', () => {
    let leaf = 0
    let gap = 0
    for (let v = 0.05; v < 0.95; v += 0.01) {
      expect(frondLeaf(0.5, v, 0.01)).toBe(true)
      if (frondLeaf(0.75, v, 0.01)) leaf++
      else gap++
    }
    expect(leaf).toBeGreaterThan(20)
    expect(gap).toBeGreaterThan(20)
  })

  it('fills in solid where the leaflets would be finer than a pixel or two', () => {
    for (let v = 0.05; v < 0.95; v += 0.01) expect(frondLeaf(0.75, v, 0.5)).toBe(true)
  })
})
