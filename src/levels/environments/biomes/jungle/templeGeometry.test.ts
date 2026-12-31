import { describe, expect, it } from 'vitest'
import { RIDE_EYE, TEMPLE_PASSAGE } from './config'
import { buildTempleGeometry, templeGlyphs, tierHalfWidth } from './templeGeometry'

const { position, color } = buildTempleGeometry().attributes

describe("the temple's face (#3202)", () => {
  it('hangs the teeth over the door the ride goes in by, clear of the rider', () => {
    let lowest = Infinity
    for (let i = 0; i < position.count; i++) {
      const inDoor = Math.abs(position.getZ(i)) < TEMPLE_PASSAGE.halfWidth - 1 && position.getX(i) < -tierHalfWidth(0) - 1
      if (inDoor && position.getY(i) > 0) lowest = Math.min(lowest, position.getY(i))
    }
    expect(lowest).toBeLessThan(TEMPLE_PASSAGE.height)
    expect(lowest).toBeGreaterThan(TEMPLE_PASSAGE.rail + RIDE_EYE + 4)
  })

  it('has masonry of the red its shader paints blocks on', () => {
    const blocks = Array.from({ length: color.count }, (_, i) => color.getX(i)).filter((r) => Math.abs(r - 0.39) < 0.05)
    expect(blocks.length).toBeGreaterThan(200)
  })

  it('cuts no glyph behind the head or over a door', () => {
    const covered = templeGlyphs(0).filter(({ at: [x, y, z] }) => Math.abs(x) > Math.abs(z) && Math.abs(z) < 75 && y < 146)
    expect(covered).toEqual([])
  })
})
