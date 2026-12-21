import { describe, expect, it } from 'vitest'
import { MESA_FOOTPRINT, MESA_HEIGHT } from './desertLayout'
import { buildMesaRock } from './mesaRock'

describe('buildMesaRock', () => {
  const geo = buildMesaRock()
  const p = geo.attributes.position

  it('stays inside the footprint the track keeps clear of, from the ground to its flat top', () => {
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < p.count; i++) {
      expect(Math.hypot(p.getX(i), p.getZ(i))).toBeLessThanOrEqual(MESA_FOOTPRINT)
      minY = Math.min(minY, p.getY(i))
      maxY = Math.max(maxY, p.getY(i))
    }
    expect(minY).toBeGreaterThanOrEqual(-15)
    expect(maxY).toBe(MESA_HEIGHT)
  })

  it('keeps its triangles cheap enough for seven instances', () => {
    expect(geo.index!.count / 3).toBeLessThan(2000)
  })
})
