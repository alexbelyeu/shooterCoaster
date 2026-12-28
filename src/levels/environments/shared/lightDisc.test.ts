import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { SOLID_FROM, lightDisc } from './lightDisc'

const RADIUS = 40
const REACH = 100
const disc = lightDisc('#ffee00', '#ff8800', RADIUS, REACH, 8)
const { position, color, uv } = disc.attributes
const points = Array.from({ length: position.count }, (_, i) => ({
  r: Math.hypot(position.getX(i), position.getY(i)),
  blue: color.getZ(i),
  alpha: color.getW(i),
  solid: Math.abs(uv.getX(i) - 0.5) <= 0.5 - SOLID_FROM,
}))

describe('a champion\'s light', () => {
  it('is white hot in the middle and coloured in its body', () => {
    expect(points.filter((p) => p.r === 0).every((p) => p.blue === 1 && p.alpha === 1)).toBe(true)
    expect(points.filter((p) => p.r > 0.65 * RADIUS).every((p) => p.blue < 0.01)).toBe(true)
  })

  it('has no hard edge: it is gone by its reach, and drops by no more than 0.6 from ring to ring', () => {
    expect(Math.max(...points.filter((p) => p.r > REACH - 0.01).map((p) => p.alpha))).toBeCloseTo(0)
    const across = 33 // 8 rays x 4 steps, and the seam
    const drops = points.slice(across).map((p, i) => points[i].alpha - p.alpha)
    expect(Math.max(...drops)).toBeLessThan(0.6)
  })

  it('hides what is behind its body, and nothing behind its rays', () => {
    const solid = points.filter((p) => p.solid)
    expect(Math.min(...solid.map((p) => p.alpha))).toBeGreaterThan(0.9)
    expect(Math.max(...solid.map((p) => p.r))).toBeGreaterThan(0.6 * RADIUS)
    expect(Math.max(...solid.map((p) => p.r))).toBeLessThan(RADIUS)
    expect(points.find((p) => p.r > 0.6 * REACH)!.solid).toBe(false)
  })

  it('is one flat RGBA fan', () => {
    expect(color.itemSize).toBe(4)
    expect(new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute).max.z).toBe(0)
  })
})
