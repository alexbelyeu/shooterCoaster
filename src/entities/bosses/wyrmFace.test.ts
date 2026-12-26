import { describe, expect, it } from 'vitest'
import { HEART_OUT, wearFace, type WyrmFace } from './wyrmFace.hot'

/** The face it settles into. */
function settled(listen: number, strike: number, hurt: number, heart: number): WyrmFace {
  const face: WyrmFace = [0, 0, 0, 0]
  for (let i = 0; i < 60; i++) wearFace(face, 1 / 60, listen, strike, hurt, heart)
  return face
}

describe('mine wyrm face', () => {
  const [brow, jaw, ears, throat] = settled(0, 0, 0, 0)

  it('listens with its brow up, its jaw drawn in and its ears pricked', () => {
    const l = settled(1, 0, 0, 0)
    expect(l[0]).toBeLessThan(brow)
    expect(l[1]).toBeLessThan(jaw)
    expect(l[2]).toBeGreaterThan(ears)
  })

  it('strikes with a scowl, its jaw dropped and its ears laid back', () => {
    const s = settled(0, 1, 0, 0)
    expect(s[0]).toBeGreaterThan(brow)
    expect(s[1]).toBeGreaterThan(jaw)
    expect(s[2]).toBeLessThan(ears)
  })

  it('winces when hurt: its brow up and its ears back', () => {
    const h = settled(0, 0, 1, 0)
    expect(h[0]).toBeLessThan(brow)
    expect(h[2]).toBeLessThan(ears)
  })

  it('lights its throat by its heart alone, never out while it fights, dark once slain', () => {
    expect(throat).toBeGreaterThan(0.3)
    expect(settled(0, 0, 0, 1)[3]).toBeGreaterThan(settled(0, 0, 0, 0.3)[3])
    expect(settled(1, 1, 1, 0)[3]).toBeCloseTo(throat)
    expect(settled(0, 0, 1, HEART_OUT)[3]).toBeCloseTo(0, 2)
  })
})
