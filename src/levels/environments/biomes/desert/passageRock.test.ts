import { describe, expect, it } from 'vitest'
import { buildPassageRock, PASSAGE_RELIEF } from './passageRock'

describe('buildPassageRock', () => {
  const box = { length: 656, width: 70, height: 60, floor: 80 }
  const torches = [0, 118, -25, 0, 118, 25]
  const geo = buildPassageRock(box.length, box.width, box.height, box.floor, torches)
  const p = geo.attributes.position
  const col = geo.attributes.color

  it('never narrows the passage the ride and the glyph panels are laid out in, nor cuts past its relief', () => {
    for (let i = 0; i < p.count; i++) {
      const z = Math.abs(p.getZ(i))
      const y = p.getY(i)
      expect(z >= box.width / 2 - 1e-3 || y >= box.floor + box.height - 1e-3).toBe(true)
      expect(z).toBeLessThanOrEqual(box.width / 2 + PASSAGE_RELIEF + 1e-3)
      expect(y).toBeLessThanOrEqual(box.floor + box.height + PASSAGE_RELIEF + 1e-3)
    }
  })

  it('faces into the passage and is brighter by a torch than far from one', () => {
    const mean = (near: boolean) => {
      let sum = 0
      let n = 0
      for (let i = 0; i < p.count; i++) {
        if (near !== Math.abs(p.getX(i)) < 40 || (!near && Math.abs(p.getX(i)) < 200)) continue
        sum += col.getX(i)
        n++
      }
      return sum / n
    }
    expect(mean(true)).toBeGreaterThan(2 * mean(false))
  })

  it('stays cheap', () => {
    expect(p.count / 3).toBeLessThan(3500)
  })
})
