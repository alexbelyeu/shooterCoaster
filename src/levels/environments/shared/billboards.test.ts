import { describe, expect, it } from 'vitest'
import { billboardGeometry } from './billboards'

describe('billboardGeometry', () => {
  it('draws each board as two triangles over its own four corners, all at its centre', () => {
    const board = { x: 1, y: 2, z: 3, halfWidth: 4, halfHeight: 5 }
    const g = billboardGeometry([board, { ...board, x: 9 }], 0.21)
    expect([...g.index!.array]).toEqual([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
    expect([...g.attributes.position.array].filter((_, i) => i % 3 === 0)).toEqual([1, 1, 1, 1, 9, 9, 9, 9])
    expect([...g.attributes.aCorner.array].slice(0, 8)).toEqual([-1, -1, 1, -1, 1, 1, -1, 1])
    expect(g.attributes.aSeed.getX(0)).toBeCloseTo(0.21)
    expect(g.attributes.aSeed.getX(4)).toBeCloseTo(0.828)
  })
})
