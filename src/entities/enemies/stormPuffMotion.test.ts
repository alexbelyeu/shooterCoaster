import { describe, expect, it } from 'vitest'
import { DODGE, FLASH, boltScale, dodgeEase, flashAt, nearMiss } from './stormPuffMotion.hot'

describe('storm puff motion', () => {
  it('flashes only in the window of each period, flickering, and rests between', () => {
    const lit: number[] = []
    for (let t = 0; t < FLASH.period * 3; t += 0.01) lit.push(flashAt(t, 0.3))
    const share = lit.reduce((a, b) => a + b, 0) / lit.length
    // Lit about 70% of a 0.5 s window in each 2.6 s period
    expect(share).toBeGreaterThan(0.1)
    expect(share).toBeLessThan(0.16)
    expect(flashAt(FLASH.window + 0.1 - 0.3, 0.3)).toBe(0)
    expect(flashAt(-0.3, 0.3)).toBe(1)
  })

  it('keeps the bolt out at rest and full at the strike', () => {
    expect(boltScale(0)).toBe(FLASH.rest)
    expect(boltScale(1)).toBe(1)
  })

  it('eases a dodge out from 0 to 1 over its time', () => {
    expect(dodgeEase(-1)).toBe(0)
    expect(dodgeEase(DODGE.s / 2)).toBeGreaterThan(0.5)
    expect(dodgeEase(DODGE.s)).toBe(1)
    expect(dodgeEase(10)).toBe(1)
  })

  it('shies from a near miss only, never from a shot that would hit', () => {
    expect(nearMiss(0)).toBe(false)
    expect(nearMiss(DODGE.clear)).toBe(false)
    expect(nearMiss((DODGE.clear + DODGE.near) / 2)).toBe(true)
    expect(nearMiss(DODGE.near + 1)).toBe(false)
  })
})
