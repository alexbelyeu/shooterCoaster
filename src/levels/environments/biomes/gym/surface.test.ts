import { describe, expect, it } from 'vitest'
import { PIT, piece, toWorld } from './blockout'
import { PATHS } from './floorPaths'
import { GYM_SCALE } from './scale'
import { gymSurface, standingSurfaceAt } from './surface.hot'

describe('gym standing surface', () => {
  it("stands the Tree on the pit's mats", () => {
    const tree = piece('tree')
    expect(standingSurfaceAt(tree.x, tree.z)).toBe(PIT.floorY + PIT.mats)
  })

  it('is the floor on a walkway, not the mats it cuts through', () => {
    const ring = PATHS[0]
    expect(standingSurfaceAt((ring.minX + ring.maxX) / 2, (ring.minZ + ring.maxZ) / 2)).toBe(0)
  })

  it('is the top of a raised mat over the floor, and the floor just off its edge', () => {
    const pad = piece('pad', 'pad-training')
    expect(standingSurfaceAt(pad.x, pad.z)).toBeCloseTo(pad.base + pad.thick)
    expect(standingSurfaceAt(pad.x + pad.w / 2 + 0.1, pad.z)).toBe(0)
  })

  it('is the bare floor where no mat lies', () => {
    const pad = piece('pad', 'pad-training')
    expect(standingSurfaceAt(pad.x, pad.z - pad.d / 2 - 0.5)).toBe(0)
  })

  it('reads the same surface in world units (#1751: the rats run on the mats, not in them)', () => {
    for (const p of [piece('tree'), piece('pad', 'pad-flame'), piece('pad', 'pad-training')]) {
      const w = toWorld({ x: p.x, y: 0, z: p.z })
      expect(gymSurface(w.x, w.z)).toBeCloseTo(standingSurfaceAt(p.x, p.z) * GYM_SCALE)
    }
  })
})
