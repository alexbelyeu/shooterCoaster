import { describe, expect, it } from 'vitest'
import { ashBand, ashGlowLevel, ashLight } from './ashGlow'

describe('the ash lit from below (level5 by night, #3244)', () => {
  it('lights the sky from 32 to 56 s, brighter once the Titan is up, and never blinks', () => {
    expect(ashGlowLevel(29)).toBe(0)
    for (let t = 32; t <= 56; t += 0.1) expect(ashGlowLevel(t)).toBeGreaterThan(0.25)
    for (let t = 42; t <= 56; t++) expect(ashGlowLevel(t)).toBe(1)
    for (let t = 28; t < 60; t += 0.1) expect(Math.abs(ashGlowLevel(t + 0.1) - ashGlowLevel(t))).toBeLessThan(0.1)
  })

  it('is lit from below, all the way round, and black at its top edge', () => {
    for (let a = 0; a < 2 * Math.PI; a += 0.1) {
      expect(ashLight(Math.sin(a), Math.cos(a), 0.1)).toBeGreaterThan(0.2)
      expect(ashLight(Math.sin(a), Math.cos(a), 1.1)).toBe(0)
    }
  })

  it('shows its inside to the rider', () => {
    const { attributes: { position }, index } = ashBand()
    const [a, b, c] = [0, 1, 2].map((i) => index!.getX(i))
    const [ux, uz] = [position.getX(b) - position.getX(a), position.getZ(b) - position.getZ(a)]
    const [vx, vz] = [position.getX(c) - position.getX(a), position.getZ(c) - position.getZ(a)]
    const [uy, vy] = [position.getY(b) - position.getY(a), position.getY(c) - position.getY(a)]
    const outward = (uy * vz - uz * vy) * position.getX(a) + (ux * vy - uy * vx) * position.getZ(a)
    expect(outward).toBeLessThan(0)
  })
})
