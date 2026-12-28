import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { sampleAtOrAfter } from '@/track/setPieces'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { mineLayout } from './mineLayout'
import { CASTOFFS, HEAPS, beside } from './mineFloor'
import { FLOOR_Y, RUBBLE, lakeDepthShare, rubble, stopeShare } from './config'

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

  it('passes something close on both sides, and over the rails, all the way from the lamp room to the lift (#2863)', () => {
    for (let s = 500; s <= 1400; s += 100) {
      const i = sampleAtOrAfter(table, s)
      const [x, y, z] = [table.x[i], table.y[i], table.z[i]]
      const near = layout.beams.filter(({ a }) => Math.hypot(a[0] - x, a[2] - z) < 45)
      expect(near.some(({ a, b }) => Math.min(a[1], b[1]) > y + 20), `over the rails at ${s}`).toBe(true)
      expect(near.filter(({ a, b }) => Math.abs(b[1] - a[1]) > 40).length, `posts at ${s}`).toBeGreaterThanOrEqual(2)
    }
  })

  it('stands its spoil heaps off the rails, out of the lake and the stope', () => {
    for (const [x, z] of HEAPS) {
      expect(index.near(x, z, 60), `heap at ${x}, ${z}`).toBe(false)
      expect(lakeDepthShare(x, z)).toBeLessThan(0)
      expect(stopeShare(x, z)).toBeLessThan(0)
    }
  })

  it('lays something of the mine on the slope every second from the drift to the lake, close to the rails and off them (#2906)', () => {
    const { from, every, count, off } = CASTOFFS
    expect(every).toBeLessThan(160) // units the car rides in a second
    for (let k = 0; k < count; k++) {
      const side = k % 4 === 2 ? 1 : -1
      const [x, , z] = beside(table, from + k * every, 0, side * off)
      expect(index.near(x, z, 26), `castoff ${k}`).toBe(false)
      expect(rubble(x, z)).toBeLessThan(1)
      expect(layout.beams.some(({ a }) => Math.hypot(a[0] - x, a[2] - z) < 40) || layout.carts.some((c) => c.tip && Math.hypot(c.x - x, c.z - z) < 1), `castoff ${k}`).toBe(true)
    }
  })
})
