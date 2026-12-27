import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { cityOf, streetTowers } from './cityLayout'
import { FACADE, massesOf } from './towerMasses'

const city = cityOf(buildArcTable(createTrackCurve(shippedLevel('level7').track)))

describe('massesOf (#2855)', () => {
  it('builds every tower inside its own box, up to its full height, the same each time', () => {
    for (const t of streetTowers(city)) {
      const masses = massesOf(t)
      expect(massesOf(t)).toEqual(masses)
      const c = (m: { yaw: number }) => Math.abs(Math.cos(m.yaw))
      const s = (m: { yaw: number }) => Math.abs(Math.sin(m.yaw))
      expect(Math.max(...masses.map((m) => Math.abs(m.x - t.x) + (c(m) * m.w + s(m) * m.d) / 2))).toBeLessThanOrEqual(t.w / 2 + 1e-6)
      expect(Math.max(...masses.map((m) => Math.abs(m.z - t.z) + (s(m) * m.w + c(m) * m.d) / 2))).toBeLessThanOrEqual(t.d / 2 + 1e-6)
      expect(Math.min(...masses.map((m) => m.y))).toBe(0)
      expect(Math.min(...masses.map((m) => m.h - m.y))).toBeGreaterThan(0)
      expect(Math.max(...masses.map((m) => m.h))).toBeCloseTo(t.h)
    }
  })

  it('puts all four facades beside the ride', () => {
    const near = city.towers.filter((t) => t.detail === 2).map((t) => massesOf(t).find((m) => m.y === 0)!.look)
    for (const facade of Object.values(FACADE)) expect(near.filter((f) => f === facade).length).toBeGreaterThan(4)
  })

  it('stands a wall behind every sign, up to its top', () => {
    for (const t of city.towers.filter((tower) => tower.signTop)) {
      const foot = massesOf(t).filter((m) => m.y === 0)
      expect(Math.max(...foot.map((m) => m.h))).toBeGreaterThan(t.signTop! - 11)
    }
  })
})
