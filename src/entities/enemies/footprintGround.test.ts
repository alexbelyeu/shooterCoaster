import { describe, expect, it } from 'vitest'
import { footprintGround } from './footprintGround.hot'

/** A step: floor at 0, a mat 17 high from x = 100 on. */
const step = (x: number) => (x >= 100 ? 17 : 0)

describe('footprintGround', () => {
  it('is the ground under its centre on the flat', () => {
    expect(footprintGround(() => 3, 0, 0, 20)).toBe(3)
  })

  it("steps up onto a mat as soon as the footprint reaches the mat's edge, not once the centre is over it", () => {
    expect(footprintGround(step, 70, 0, 20)).toBe(0)
    expect(footprintGround(step, 85, 0, 20)).toBe(17)
    expect(footprintGround(step, 110, 0, 20)).toBe(17)
  })

  it('stays on the mat until the whole footprint is off it', () => {
    expect(footprintGround((x) => (x < 100 ? 17 : 0), 115, 0, 20)).toBe(17)
    expect(footprintGround((x) => (x < 100 ? 17 : 0), 125, 0, 20)).toBe(0)
  })
})
