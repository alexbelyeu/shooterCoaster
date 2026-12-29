import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { shippedLevel } from '@/levels/shippedLevels'
import { HARBOUR, LIGHTHOUSE, MAST } from './config'
import { skyLayout } from './skyLayout'
import { footprint, skyDressing } from './skyDressing'
import { pathNetwork, skyTurf, type TurfMesh } from './islandTurf'

/** The drawn turf's height at (x, z), or null off it. */
function surfaceAt({ positions: p, index }: TurfMesh, x: number, z: number): number | null {
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]
    const d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2])
    const wa = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (z - p[c + 2])) / d
    const wb = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (z - p[c + 2])) / d
    const wc = 1 - wa - wb
    if (wa >= -1e-6 && wb >= -1e-6 && wc >= -1e-6) return wa * p[a + 1] + wb * p[b + 1] + wc * p[c + 1]
  }
  return null
}

/** The turf at the middle of a spot and round its edge (where that's still on the island). */
const heightsRound = (mesh: TurfMesh, x: number, z: number, r: number) =>
  [[0, 0], ...Array.from({ length: 8 }, (_, k) => [Math.sin(k * Math.PI / 4) * r, Math.cos(k * Math.PI / 4) * r])]
    .map(([dx, dz]) => surfaceAt(mesh, x + dx, z + dz))
    .filter((y): y is number => y !== null)

describe("Sky Harbour's island turf (#1839)", () => {
  const table = buildArcTable(createTrackCurve(shippedLevel('level9').track))
  const layout = skyLayout(table)
  const dressed = skyDressing(layout, table)
  const turf = skyTurf(layout, dressed, buildTrackIndex(table))

  it('stands every prop on the turf on a flat spot at its island top', () => {
    let checked = 0
    layout.islands.forEach((isle, n) => {
      const on = dressed.props.filter((p) => footprint(p) > 0 && p.y === isle.top && Math.hypot(p.x - isle.x, p.z - isle.z) < isle.radius * 1.02)
      for (const p of on) {
        for (const y of heightsRound(turf[n], p.x, p.z, footprint(p))) expect(y).toBeCloseTo(isle.top, 3)
        checked++
      }
    })
    expect(checked).toBeGreaterThan(200)
  })

  it("keeps the lighthouse's footing and the mooring mast on the flat", () => {
    for (const [x, z, r] of [[LIGHTHOUSE.x, LIGHTHOUSE.z, LIGHTHOUSE.radius * 2.2], [MAST.x, MAST.z, 14]]) {
      for (const y of heightsRound(turf[0], x, z, r)) expect(y).toBeCloseTo(HARBOUR.top, 3)
    }
  })

  it('only ever rises over the top, and meets the keel at the rim', () => {
    turf.forEach((mesh, n) => {
      const top = layout.islands[n].top
      for (let i = 1; i < mesh.positions.length; i += 3) expect(mesh.positions[i]).toBeGreaterThanOrEqual(top - 1e-3)
      // The outermost ring is the last 14 * rings vertices
      const rings = (Math.sqrt(1 + (8 * (mesh.rise.length - 1)) / 14) - 1) / 2
      for (let v = mesh.rise.length - 14 * rings; v < mesh.rise.length; v++) expect(mesh.positions[v * 3 + 1]).toBeCloseTo(top, 3)
    })
  })

  it("raises Harbour Island's open turf into hills, with paths worn through the town", () => {
    const harbour = turf[0]
    let raised = 0
    let highest = 0
    for (let v = 0; v < harbour.rise.length; v++) {
      const h = harbour.positions[v * 3 + 1] - HARBOUR.top
      highest = Math.max(highest, h)
      if (h > 3) raised++
    }
    expect(highest).toBeGreaterThan(15)
    expect(raised / harbour.rise.length).toBeGreaterThan(0.15)
    expect(harbour.worn.filter((w) => w > 0.5).length).toBeGreaterThan(100)
  })

  it('joins every node to the path network without a loop', () => {
    const nodes = [{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 0, z: 30 }, { x: 50, z: 50 }]
    const segs = pathNetwork(nodes)
    expect(segs).toHaveLength(nodes.length - 1)
    expect(segs[0]).toEqual([0, 0, 10, 0])
  })
})
