import { describe, expect, it } from 'vitest'
import { hitRadiusOf } from './hitRadius'
import { STORM } from './puffMerge'

describe('hitRadiusOf', () => {
  it('multiplies the base radius by its scale and radiusScale', () => {
    expect(hitRadiusOf(10, 1.5, 1)).toBe(15)
    expect(hitRadiusOf(10, 1, 2)).toBe(20)
  })

  it('a thunderhead is hit at STORM.radius times a puff, as a prop and not a mutation that a re-registration drops', () => {
    expect(hitRadiusOf(40, 1, STORM.radius) ** 2).toBe(40 * 40 * STORM.radius * STORM.radius)
  })
})
