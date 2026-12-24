import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildFortress, sortPieces } from './IceFortress'

/** The pieces' depths along `view`, in the order the index draws them. */
function drawnDepths({ geometry, pieces }: ReturnType<typeof buildFortress>, view: THREE.Vector3): number[] {
  const index = geometry.index!
  const depths: number[] = []
  for (let at = 0; at < index.count;) {
    const { centre, from, to } = pieces.find((p) => p.from === index.getX(at))!
    depths.push(centre.dot(view))
    at += to - from
  }
  return depths
}

describe('Ice Fortress (#2467)', () => {
  it('draws its see-through pieces far to near from every side, each vertex once', () => {
    const fortress = buildFortress()
    for (const [x, y, z] of [[0, 0, 1], [0.7, -0.2, -0.7], [-1, 0.3, 0.1]]) {
      const view = new THREE.Vector3(x, y, z).normalize()
      sortPieces(fortress, view)
      const depths = drawnDepths(fortress, view)
      expect(depths).toHaveLength(fortress.pieces.length)
      expect(depths).toEqual([...depths].sort((a, b) => b - a))
      expect(new Set(fortress.geometry.index!.array).size).toBe(fortress.geometry.attributes.position.count)
    }
  })

  it('writes the index again only when the order changes', () => {
    const fortress = buildFortress()
    const view = new THREE.Vector3(0.6, 0, 0.8)
    const { index } = fortress.geometry
    sortPieces(fortress, view)
    expect(index!.version).toBe(1)
    sortPieces(fortress, view)
    expect(index!.version).toBe(1)
  })

  it("carries each piece's opacity in its colour", () => {
    const { color } = buildFortress().geometry.attributes
    const opacities = new Set(Array.from({ length: color.count }, (_, v) => +color.getW(v).toFixed(2)))
    expect([...opacities].sort()).toEqual([0.6, 0.65, 0.7, 0.75, 0.8])
  })
})
