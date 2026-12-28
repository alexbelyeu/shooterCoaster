import { describe, expect, it } from 'vitest'
import { createRng } from '@/utils/rng'
import { shippedLevels } from '@/levels/shippedLevels'
import { STILL, nearestIndex, world } from '@/testing/placementWorlds'
import { FORMATIONS, formationFrame, formationSlots, slotOffset, type ChoreographedFormation } from './formations'
import { indexAhead } from './riderView'

describe('formationSlots', () => {
  it('is deterministic per seed and differs between seeds', () => {
    const a = formationSlots('v', 25, createRng(1337))
    const b = formationSlots('v', 25, createRng(1337))
    const c = formationSlots('v', 25, createRng(1338))
    expect(a).toEqual(b)
    expect(a).not.toEqual(c)
  })

  it('scales every slot by the wave spread (#1059)', () => {
    const a = formationSlots('spiral', 12, createRng(1337))
    const b = formationSlots('spiral', 12, createRng(1337), 2)
    for (let i = 0; i < a.length; i++) {
      expect(b[i].local.x).toBeCloseTo(a[i].local.x * 2)
      expect(b[i].local.y).toBeCloseTo(a[i].local.y * 2)
      expect(b[i].local.z).toBeCloseTo(a[i].local.z * 2)
    }
  })

  it.each(Object.keys(FORMATIONS) as ChoreographedFormation[])('%s: keeps the count, groups no larger than the spec', (f) => {
    for (const count of [1, 7, 25, 50]) {
      const slots = formationSlots(f, count, createRng(1))
      expect(slots).toHaveLength(count)
      const sizes = new Map<number, number>()
      for (const s of slots) sizes.set(s.group, (sizes.get(s.group) ?? 0) + 1)
      for (const size of sizes.values()) expect(size).toBeLessThanOrEqual(FORMATIONS[f].groupSize)
      for (const s of slots) expect(s.groupSize).toBe(sizes.get(s.group))
    }
  })

  it('lays a V out leader first, arms alternating and trailing away', () => {
    const n = 9
    const slots = Array.from({ length: n }, (_, i) => slotOffset('v', i, n, 100))
    expect(slots[0]).toEqual({ x: 0, y: 0, z: 0 })
    for (let i = 1; i < n; i += 2) {
      const left = slots[i]
      const right = slots[i + 1]
      expect(left.x).toBeLessThan(0)
      expect(right.x).toBeCloseTo(-left.x)
      expect(right.z).toBeCloseTo(left.z)
      if (i > 1) expect(left.z).toBeGreaterThan(slots[i - 2].z)
    }
  })
})

describe('track frame', () => {
  const { table } = world(shippedLevels()[0])

  it('walks ahead around the loop', () => {
    const i = indexAhead(table, 100, 500)
    expect(table.s[i] - table.s[100]).toBeCloseTo(500, -1)
    const wrapped = indexAhead(table, table.count - 10, 500)
    expect(wrapped).toBeLessThan(table.count / 2)
  })

  it('anchors later groups further ahead, alternating sides', () => {
    const a = formationFrame(table, 0, 'line', 0, STILL, Infinity)
    const b = formationFrame(table, 0, 'line', 1, STILL, Infinity)
    expect(a.sideSign).toBe(1)
    expect(b.sideSign).toBe(-1)
    expect(nearestIndex(table, b.track)).toBeGreaterThan(nearestIndex(table, a.track))
    expect(Math.hypot(a.forward.x, a.forward.z)).toBeCloseTo(1)
    expect(a.forward.x * a.right.x + a.forward.z * a.right.z).toBeCloseTo(0)
  })
})
