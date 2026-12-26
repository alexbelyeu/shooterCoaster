import { beforeEach, describe, expect, it } from 'vitest'
import { LAMPS, lampLight, relight, snuff } from './lamps.hot'
import { TEMPLE } from './config'

const at = (pair: number) => (pair - (LAMPS.pairs - 1) / 2) * LAMPS.spacing

describe("the temple passage's lamps (#2690)", () => {
  beforeEach(() => {
    relight(LAMPS.outS)
    relight(LAMPS.backS)
  })

  it('cover the passage from door to door', () => {
    expect(LAMPS.pairs * LAMPS.spacing).toBe(2 * TEMPLE.base)
  })

  it('a spider puts out the pair it is over, and no other; gone, it comes back', () => {
    snuff(at(4) + 0.4 * LAMPS.spacing)
    expect(relight(LAMPS.outS)).toBe(true)
    expect(Array.from({ length: LAMPS.pairs }, (_, k) => lampLight(at(k)))).toEqual([1, 1, 1, 1, 0, 1])
    expect(lampLight(at(3.5))).toBeCloseTo(0.5)
    relight(LAMPS.backS)
    expect(lampLight(at(4))).toBe(1)
    expect(relight(1)).toBe(false)
  })

  it('a pause keeps them as they are', () => {
    snuff(at(0))
    expect(relight(0)).toBe(false)
    relight(LAMPS.outS)
    expect(lampLight(at(0))).toBe(0)
  })

  it('one at either door, or past it, is no pair out of range', () => {
    snuff(-TEMPLE.base)
    snuff(TEMPLE.base)
    relight(LAMPS.outS)
    expect([lampLight(-TEMPLE.base), lampLight(at(1)), lampLight(TEMPLE.base)]).toEqual([0, 1, 1])
  })
})
