import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { type Beam, mineLayout } from './mineLayout'
import { floorDressing } from './mineFloor'
import { FLOOR_Y, RUBBLE, lakeDepthShare, rubble } from './config'

describe("level 10's floor (#1840)", () => {
  const table = buildArcTable(createTrackCurve(shippedLevel('level10').track))
  const layout = mineLayout(table)
  const index = buildTrackIndex(table)

  it('heaves rubble over a fifth or more of the floor, none at the machines or the spire', () => {
    let heaved = 0
    let all = 0
    for (let x = -2000; x < 2300; x += 40) {
      for (let z = -1900; z < 1900; z += 40) {
        all++
        if (rubble(x, z) > 0.5) heaved++
      }
    }
    expect(heaved / all).toBeGreaterThan(0.2)
    for (const [x, z, r] of RUBBLE.flat) expect(rubble(x + r * 0.7, z)).toBe(0)
  })

  it('buries none of the rails and carts laid on the floor', () => {
    const laid = layout.beams.filter((b) => (b.iron || b.thick === 2.4) && Math.max(b.a[1], b.b[1]) <= FLOOR_Y + 2)
    for (const b of laid) for (const p of [b.a, b.b]) expect(p[1] - rubble(p[0], p[2]), `rail at ${p.map(Math.round)}`).toBeGreaterThan(FLOOR_Y - 2)
    for (const c of layout.carts) expect(rubble(c.x, c.z)).toBeLessThan(1)
  })

  it('dresses the floor beside the ride with rubble, old rails and timber, off the rails and out of the lake', () => {
    const dressing: Beam[] = []
    floorDressing(table, dressing, [])
    expect(dressing.length).toBeGreaterThan(200)
    expect(dressing.some((b) => b.iron) && dressing.some((b) => b.ore)).toBe(true)
    for (const { a, b } of dressing) {
      for (const [x, , z] of [a, b]) {
        expect(index.near(x, z, 40), `beam at ${Math.round(x)}, ${Math.round(z)}`).toBe(false)
        expect(lakeDepthShare(x, z)).toBeLessThan(0)
      }
    }
  })
})
