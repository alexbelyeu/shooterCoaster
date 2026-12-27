import { describe, expect, it } from 'vitest'
import type * as THREE from 'three'
import { TENT_RING } from '@/canvas/titlePark'
import { BIG_TOPS } from './layout'
import { TENT_SINK } from './parkSpec'
import { buildTent } from './tentGeometry'

const { tentBase, tentStripes, tentLight } = buildTent()

const corners = (g: THREE.BufferGeometry) => {
  const { array } = g.attributes.position
  return Array.from({ length: array.length / 3 }, (_, i) => ({ y: array[i * 3 + 1], r: Math.hypot(array[i * 3], array[i * 3 + 2]) }))
}

describe('the big tops (#2861)', () => {
  it('stripes the canvas from the peak down to its sunk foot, half white and half in the tent\'s colour', () => {
    const ys = corners(tentStripes).map((p) => p.y)
    expect(Math.max(...ys)).toBeCloseTo(56)
    expect(Math.min(...ys)).toBeCloseTo(-TENT_SINK)
  })

  it('keeps its guy ropes off the rails 40 from a big top and off the title\'s coaster', () => {
    const reach = Math.max(...corners(tentBase).map((p) => p.r))
    for (const t of BIG_TOPS) expect((reach - 25) * t.scale).toBeLessThan(40 - 6)
    const above = Math.max(...corners(tentBase).filter((p) => p.y > -TENT_SINK / 2 + 1).map((p) => p.r))
    expect(above * (TENT_RING.radius / 25)).toBeLessThan(TENT_RING.radius + 6)
  })

  it('runs the lit doorway down to the foot of the wall, so a slope never shows its end', () => {
    expect(Math.min(...corners(tentLight).map((p) => p.y))).toBeCloseTo(-TENT_SINK)
  })
})
