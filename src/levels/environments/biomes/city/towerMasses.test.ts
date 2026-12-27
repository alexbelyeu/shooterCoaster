import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { cityOf, layoutHeroTower, streetTowers } from './cityLayout'
import { FACADE, massesOf, PART } from './towerMasses'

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
      expect(Math.min(...masses.map((m) => m.top - m.y))).toBeGreaterThan(0)
      expect(Math.max(...masses.map((m) => m.top))).toBeCloseTo(t.h)
    }
  })

  it('puts all four facades beside the ride', () => {
    const near = city.towers.filter((t) => t.detail === 'full').map((t) => massesOf(t).find((m) => m.y === 0)!.look)
    for (const facade of Object.values(FACADE)) expect(near.filter((f) => f === facade).length).toBeGreaterThan(4)
  })

  it('never draws a wall and its trim in one plane, where they would flicker (#2884)', () => {
    const overlap = (at: number, size: number, otherAt: number, other: number) => Math.min(at + size / 2, otherAt + other / 2) - Math.max(at - size / 2, otherAt - other / 2)
    for (const t of streetTowers(city)) {
      const masses = massesOf(t).filter((m) => m.yaw === 0)
      const trims = masses.filter((m) => m.look >= PART.trim)
      for (const wall of masses.filter((m) => m.look < PART.trim)) {
        for (const trim of trims) {
          if (Math.min(wall.top, trim.top) - Math.max(wall.y, trim.y) < 1e-6) continue
          const [x, z] = [overlap(wall.x, wall.w, trim.x, trim.w), overlap(wall.z, wall.d, trim.z, trim.d)]
          const flush = (a: number, size: number, b: number, other: number) => [-0.5, 0.5].some((s) => Math.abs(a + s * size - b - s * other) < 0.1)
          expect(x > 1e-6 && flush(wall.z, wall.d, trim.z, trim.d), `front of the tower at ${t.x}, ${t.z}`).toBe(false)
          expect(z > 1e-6 && flush(wall.x, wall.w, trim.x, trim.w), `side of the tower at ${t.x}, ${t.z}`).toBe(false)
        }
      }
    }
  })

  it('builds the hero tower of stone alone', () => {
    for (const tier of layoutHeroTower().tiers) expect(new Set(massesOf(tier).map((m) => m.look))).toEqual(new Set([FACADE.stone, FACADE.stone + PART.trim]))
  })

  it('stands a wall behind every sign, up to its top', () => {
    for (const t of city.towers.filter((tower) => tower.signTop)) {
      const foot = massesOf(t).filter((m) => m.y === 0)
      expect(Math.max(...foot.map((m) => m.top))).toBeGreaterThan(t.signTop! - 11)
    }
  })
})
