import { describe, expect, it } from 'vitest'
import { WHIPPER, newWhipperPose, whipperPose } from './whipperMotion.hot'

describe('a whipper (#1391)', () => {
  it('drops about a body length, swings on the rope and settles hanging below where they let go', () => {
    const p = newWhipperPose()
    expect(whipperPose(0, p).up).toBeCloseTo(0)
    expect(whipperPose(WHIPPER.fallS, p).up).toBeCloseTo(-WHIPPER.fall)
    let widest = 0
    for (let t = WHIPPER.fallS; t < WHIPPER.fallS + 2; t += 0.05) widest = Math.max(widest, Math.abs(whipperPose(t, p).right))
    expect(widest).toBeGreaterThan(15)
    whipperPose(30, p)
    expect(p.up).toBeCloseTo(-WHIPPER.fall, 1)
    expect(p.right).toBeCloseTo(0, 1)
    expect(p.out).toBeCloseTo(WHIPPER.out, 1)
    expect(p.rope).toBe(WHIPPER.rope)
  })
})
