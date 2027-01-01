import { describe, expect, it } from 'vitest'
import { nearerTarget } from './nearerTarget'

const order = (...targets: [string, number][]) =>
  targets.map(([id, d]) => ({ id, d })).sort(nearerTarget).map(({ id }) => id)

describe('nearerTarget', () => {
  it('puts the nearest first', () => {
    expect(order(['a', 9], ['b', 4], ['c', 4.001])).toEqual(['b', 'c', 'a'])
  })

  it('gives two targets as far away as each other one order, whichever way the last bit rounds and whichever registered first', () => {
    const d = 290 ** 2 + 90 ** 2
    const bit = d * Number.EPSILON
    for (const off of [-bit, 0, bit]) {
      expect(order(['champion-3', d], ['champion-0', d + off])).toEqual(['champion-0', 'champion-3'])
      expect(order(['champion-0', d + off], ['champion-3', d])).toEqual(['champion-0', 'champion-3'])
    }
  })
})
