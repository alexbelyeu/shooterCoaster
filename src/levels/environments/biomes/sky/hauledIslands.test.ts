import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import { HAULED, HAULED_ISLES, STRAIGHT, haul, hauled, hauledAt, resetHauls } from './hauledIslands.hot'
import { hauledRockGeometry, KEEL_DEPTH } from './skyGeometry'

const at = (i: number, t: number) => hauledAt({ x: 0, y: 0, z: 0 }, i, t)

describe('what the Kite Fortress hauls about (#2565)', () => {
  afterEach(resetHauls)

  it("lies along the finale's straight, at the rider's eye", () => {
    const { track } = shippedLevel('level9')
    const table = buildArcTable(createTrackCurve(track))
    const eye = getTrackDimensions(track).eyeHeight
    for (let i = 0; i < table.count; i++) {
      if (table.t[i] < 0.798 || table.t[i] > 0.83) continue
      expect(table.z[i]).toBeCloseTo(STRAIGHT.z, 0)
      expect(table.y[i] + eye).toBeCloseTo(STRAIGHT.y, 0)
      expect(table.x[i + 1]).toBeGreaterThan(table.x[i])
    }
  })

  it('starts each haul once, until a new run', () => {
    haul(0, 10, 43)
    haul(0, 90, 44)
    expect(HAULED[0]).toBe(43)
    expect([hauled(0, 43), hauled(0, 50), hauled(1, 50)]).toEqual([0, 1, 0])
    resetHauls()
    expect(hauled(0, 50)).toBe(0)
  })

  it('keeps every island clear of the car, coming, holding and going', () => {
    haul(0, 0, 0)
    haul(1, 50, 3)
    haul(2, 150, 6)
    haul(3, 250, 9)
    for (let t = 0; t < 12; t += 0.05) {
      HAULED_ISLES.forEach(([n, , , , radius, tall], i) => {
        if (t < HAULED[n]) return
        const p = at(i, t)
        const beside = Math.abs(p.z - STRAIGHT.z) - radius
        const over = p.y - KEEL_DEPTH * radius * tall - STRAIGHT.y
        expect(Math.max(beside, over)).toBeGreaterThan(40)
      })
    }
  })

  it('brings the pass down round the car again as he lets go, from out of sight (#2947)', () => {
    haul(1, 0, 0)
    haul(2, 100, 5)
    const held = at(1, 8)
    haul(3, 400, 8)
    expect(at(1, 8)).toEqual(held)
    expect(held.y).toBeGreaterThan(STRAIGHT.y + 1500)
    HAULED_ISLES.forEach(([n, ahead, aside, up], i) => {
      if (n) expect(at(i, 10)).toEqual({ x: 400 + ahead, y: STRAIGHT.y + up, z: STRAIGHT.z + aside })
    })
  })

  it('is rock in facets from close under it, day and night, none a blank slab over the view (#3242)', () => {
    const [, , , , radius, tall] = HAULED_ISLES[0]
    for (const night of [false, true]) {
      const g = hauledRockGeometry(night)
      const { position: p, color: c, normal: n } = g.attributes
      const tones = new Set<string>()
      for (let i = 0; i < p.count; i += 3) {
        // The rock's faces turned down at the car
        if (n.getY(i) > -0.3 || p.getY(i) > -0.16) continue
        const [a, b, d] = [0, 1, 2].map((k) => new THREE.Vector3(p.getX(i + k), p.getY(i + k) * tall, p.getZ(i + k)).multiplyScalar(radius))
        expect(b.sub(a).cross(d.sub(a)).length() / 2).toBeLessThan(4000)
        const rgb = [c.getX(i), c.getY(i), c.getZ(i)]
        // Full white is where the old slab burnt out
        expect(Math.min(...rgb)).toBeLessThan(0.8)
        tones.add(rgb.map((v) => Math.round(v * 20)).join())
      }
      expect(tones.size).toBeGreaterThan(30)
      g.dispose()
    }
  })

  it('swings its fall across the car: its near edge comes from ahead to behind', () => {
    haul(0, 0, 0)
    const edge = (t: number) => at(0, t).x - 0.92 * HAULED_ISLES[0][4]
    expect(edge(0)).toBeGreaterThan(1000)
    expect(edge(1.4)).toBeLessThan(0)
  })

  it("fills an upright phone's left side with the pass's near island, short of the middle (#2735)", () => {
    const halfW = 0.55
    haul(1, 0, 0)
    const p = at(4, 1.3)
    const radius = HAULED_ISLES[4][4]
    const edge = (p.z - STRAIGHT.z + radius) / (p.x * halfW)
    const outer = (p.z - STRAIGHT.z - radius) / (p.x * halfW)
    expect(edge).toBeGreaterThan(-0.4)
    expect(edge).toBeLessThan(-0.2)
    expect(outer).toBeLessThan(-1)
  })
})
