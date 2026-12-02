import { describe, expect, it } from 'vitest'
import { PIECES, PIT, STAR, TREE_GAP, pieceToBlockout, piece, treeHeadLean, treeSolidBoxes } from './blockout'
import { EPS, outsideBox, trackDistance, vertices } from './geometryChecks'
import { RAIL_CLEARANCE } from './gymTrack'
import { buildTreeWood, treePanelSpecs } from './treeTrunk'
import { buildWallPanels } from './wallPanels'

const tree = piece('tree')
const wood = buildTreeWood(tree)
const specs = treePanelSpecs(tree)
const caves = vertices(buildWallPanels(specs.caves).positions)
const head = vertices(buildWallPanels(specs.head).positions).map(([a, y, f]): [number, number, number] => [a + specs.headAt[0], y + specs.headAt[1], f + specs.headAt[2]])

describe('the Tree (#519)', () => {
  it('keeps its wood inside its footprint, with finite positions', () => {
    expect(wood.positions.every(Number.isFinite)).toBe(true)
    expect(wood.tone).toHaveLength(wood.positions.length / 9)
    // The roots sink into the pit floor.
    expect(outsideBox(tree, vertices(wood.positions), 2)).toBe(0)
  })

  it('keeps its headwall and caves inside its footprint', () => {
    expect(outsideBox(tree, caves)).toBe(0)
    expect(outsideBox(tree, head)).toBe(0)
    expect(Math.max(...head.map(([, , f]) => f))).toBeLessThanOrEqual(tree.caveDepth + treeHeadLean(tree) + EPS)
  })

  it('keeps its wood, caves and headwall inside the solid boxes the ride is held off (#613)', () => {
    const boxes = treeSolidBoxes(tree)
    const inSome = ([a, y, f]: [number, number, number]) =>
      boxes.some((b) => a >= b.minA - EPS && a <= b.maxA + EPS && f >= b.minF - EPS && f <= b.maxF + EPS && y + tree.base >= b.minY - EPS && y + tree.base <= b.maxY + EPS)
    expect([...vertices(wood.positions), ...caves, ...head].filter((v) => !inSome(v))).toEqual([])
  })

  it('keeps its wood, caves and headwall off the track by its rail clearance (#613)', () => {
    const nearest = Math.min(
      ...[...vertices(wood.positions), ...caves, ...head].map(([a, y, f]) => {
        const { x, z } = pieceToBlockout(tree, a, f)
        return trackDistance({ x, y: y + tree.base, z })
      }),
    )
    expect(nearest).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
  })

  it('has a gap between its solid trunk and the back wall the coaster fits through, cave to cave (#671)', () => {
    const inGap = vertices(wood.positions).filter(([a, y, f]) => Math.abs(a) < TREE_GAP.halfAlong && f > TREE_GAP.minF && f < TREE_GAP.maxF && y > 0.7 && y < TREE_GAP.height)
    expect(inGap).toHaveLength(0)
    expect(TREE_GAP.maxF - TREE_GAP.minF).toBeGreaterThanOrEqual(2 * RAIL_CLEARANCE)
    expect(TREE_GAP.height).toBeGreaterThanOrEqual(2 * RAIL_CLEARANCE)
    // The trunk is solid from the pit floor up, in front of the gap, and closes it over the top.
    const trunk = vertices(wood.positions).filter(([a]) => Math.abs(a) < 1)
    expect(trunk.some(([, y, f]) => y < 0.5 && f > TREE_GAP.maxF)).toBe(true)
    expect(trunk.some(([, y, f]) => y > TREE_GAP.height && f < TREE_GAP.maxF)).toBe(true)
  })
})

describe('the Tree at the end of the hall (Alex, 28 Nov)', () => {
  const starr = PIECES.find((p) => p.id === 'w-starr')
  const shield = PIECES.find((p) => p.id === 'w-shield')
  if (starr?.kind !== 'sport' || shield?.kind !== 'sport') throw new Error('blockout has no Starr or Shield wall')

  it('runs from the Starr wall to the pit\'s end, no gap between them', () => {
    expect(tree.x - tree.width / 2).toBeCloseTo(starr.x, 6)
    expect(tree.x + tree.width / 2).toBeLessThanOrEqual(PIT.maxX)
  })

  it('stands on the east wall, no gap behind its back panel (Alex, 2 Dec), keeping the arch under its head', () => {
    const back = treeSolidBoxes(tree).find((b) => b.id.endsWith(':back'))
    expect(back && tree.z + back.minF).toBeCloseTo(0, 6)
    expect(TREE_GAP.maxF).toBeGreaterThan(TREE_GAP.minF)
  })

  it('leaves the star in the middle of the end wall in view, from its front to the Shield\'s face at the star\'s height', () => {
    const treeFront = tree.z + tree.caveDepth + treeHeadLean(tree)
    // The Shield's overhang at the star's height: its profile's segments, each `len` up the wall at `angle` off vertical.
    let up = 0
    let out = 0
    for (const seg of shield.profile) {
      const a = (seg.angle * Math.PI) / 180
      const rise = Math.min(seg.len * Math.cos(a), Math.max(0, STAR.centre.y - shield.base - up))
      out += rise * Math.tan(a)
      up += seg.len * Math.cos(a)
    }
    const shieldFace = shield.z - out
    expect(Math.abs(STAR.centre.z - (treeFront + shieldFace) / 2)).toBeLessThan(0.1)
  })
})

