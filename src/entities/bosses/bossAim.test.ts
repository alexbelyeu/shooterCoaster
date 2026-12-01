import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { fallDrop, frameAnchor, lookSlope, type FrameRule } from './bossAim.hot'

const RULE: FrameRule = { above: 90, minClearance: 160, maxLookSlope: 0.4 }
const NORTH = { x: 0, z: -1 }

describe('bossAim', () => {
  it('reads the camera\'s pitch as rise over run, 0 straight up or down', () => {
    expect(lookSlope({ x: 0, y: -0.2, z: -1 })).toBeCloseTo(-0.2, 9)
    expect(lookSlope({ x: 3, y: 2, z: 4 })).toBeCloseTo(0.4, 9)
    expect(lookSlope({ x: 0, y: -1, z: 0 })).toBe(0)
  })

  it('frames an anchor `ahead` on the heading and `side` to its right, `above` the look point, its slope clamped, over its clearance (#966)', () => {
    const out = new THREE.Vector3()
    const cam = new THREE.Vector3(10, 300, 20)
    frameAnchor(out, cam, NORTH, 500, 40, RULE, () => 0)
    expect([out.x, out.y, out.z]).toEqual([50, 390, -480])
    expect(frameAnchor(out, cam, NORTH, 500, 0, RULE, () => 0, -0.2).y).toBeCloseTo(300 - 100 + 90, 9)
    expect(frameAnchor(out, cam, NORTH, 500, 0, RULE, () => 0, -5).y).toBe(300 - 0.4 * 500 + 90)
    expect(frameAnchor(out, cam, NORTH, 500, 0, RULE, () => 600, 0).y).toBe(600 + RULE.minClearance)
  })

  it('drops a defeated boss from rest under its gravity', () => {
    expect(fallDrop(-1, 240)).toBe(0)
    expect(fallDrop(0, 240)).toBe(0)
    expect(fallDrop(2, 240)).toBe(480)
  })
})
