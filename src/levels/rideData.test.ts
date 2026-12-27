import { describe, expect, it } from 'vitest'
import type { RailPoint } from '@/track/curves/SplineCurve'
import { GYM_WALLS } from '@/levels/environments/biomes/gym/walls'
import { JUNGLE_WALLS } from '@/levels/environments/biomes/jungle/walls'
import { createRng } from '@/utils/rng'
import { decode, encode, packPoints, packWall, roundNumbers, roundPoints, unpackPoints, unpackWalls, type RidePrecision } from './rideData'

/** A ride-sized wander of control points, every third one rolled. */
function points(seed: number): RailPoint[] {
  const rand = createRng(seed)
  const out: RailPoint[] = []
  let [x, y, z] = [-1234.567, 48.25, 638.4]
  for (let i = 0; i < 300; i++) {
    x += (rand() - 0.5) * 130
    y += (rand() - 0.5) * 40
    z += (rand() - 0.5) * 130
    const p: RailPoint = { x, y, z }
    if (i % 3 === 0) {
      const a = (rand() - 0.5) * 2
      p.up = { x: Math.sin(a), y: Math.cos(a), z: (rand() - 0.5) * 0.1 }
    }
    out.push(p)
  }
  return out
}

describe('ride data', () => {
  it.each([
    [{ position: 0, up: 2 }],
    [{ position: 2, up: 4 }],
  ] as [RidePrecision][])('unpacks to the rounded points, each within half a unit of its last decimal (%o)', (precision) => {
    const source = points(precision.position + 7)
    const shipped = unpackPoints(packPoints(source, precision))
    expect(shipped).toEqual(roundPoints(source, precision))
    let worstPosition = 0
    let worstUp = 0
    let upsKept = 0
    shipped.forEach((p, i) => {
      const s = source[i]
      worstPosition = Math.max(worstPosition, Math.abs(p.x - s.x), Math.abs(p.y - s.y), Math.abs(p.z - s.z))
      if (s.up && p.up) {
        upsKept++
        worstUp = Math.max(worstUp, Math.abs(p.up.x - s.up.x), Math.abs(p.up.y - s.up.y), Math.abs(p.up.z - s.up.z))
      }
    })
    expect(shipped).toHaveLength(source.length)
    expect(upsKept).toBe(source.filter((p) => p.up).length)
    expect(worstPosition).toBeLessThanOrEqual(0.5 * 10 ** -precision.position + 1e-9)
    expect(worstUp).toBeLessThanOrEqual(0.5 * 10 ** -precision.up + 1e-12)
  })

  it('packs a ride laid out in a turned frame in that frame, and turns it back', () => {
    const precision = { position: 0, up: 2 }
    const yaw = 0.7
    const source = points(11)
    const packed = packPoints(source, precision, yaw)
    const shipped = unpackPoints(packed)
    expect(packed.yaw).toBe(yaw)
    expect(shipped).toEqual(roundPoints(source, precision, yaw))
    let worst = 0
    shipped.forEach((p, i) => (worst = Math.max(worst, Math.hypot(p.x - source[i].x, p.y - source[i].y, p.z - source[i].z))))
    expect(worst).toBeLessThanOrEqual(Math.sqrt(3) / 2 + 1e-9)
    // A straight along the frame's x packs as its one step, then zeros: no change from step to step.
    const straight = [0, 1, 2, 3].map((k) => ({ x: 100 * k * Math.cos(yaw), y: 5, z: -100 * k * Math.sin(yaw) }))
    expect(decode(packPoints(straight, precision, yaw).xyz)).toEqual([0, 100, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0])
  })

  it('packs positions as the first point, the first step, then each step\'s change, column by column', () => {
    const turning = [{ x: 0, y: 2, z: 0 }, { x: 10, y: 2, z: 0 }, { x: 20, y: 3, z: 1 }, { x: 30, y: 4, z: 3 }]
    expect(decode(packPoints(turning, { position: 0, up: 2 }).xyz)).toEqual([0, 10, 0, 0, 2, 0, 1, 0, 0, 0, 1, 1])
    expect(unpackPoints(packPoints(turning, { position: 0, up: 2 }))).toEqual(turning)
  })

  it('writes a whole number a character, small ones in plain ASCII with no quote, and refuses one that has none', () => {
    const numbers = [0, -1, 1, 25, -25, 3000, -27000, 168000]
    expect([...encode(numbers)]).toHaveLength(numbers.length)
    expect(decode(encode(numbers))).toEqual(numbers)
    expect(encode(Array.from({ length: 51 }, (_, i) => i - 25))).toMatch(/^[(-[]+$/)
    expect(() => encode([27700])).toThrow()
    expect(() => encode([NaN])).toThrow()
  })

  it('packs ups as index steps, then the changes of x and z, then what y is off the unit vector', () => {
    const up = { x: 0.5, y: 0.86, z: -0.123456 }
    const source = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0, up }, { x: 2, y: 0, z: 0, up }, { x: 3, y: 0, z: 0 }, { x: 4, y: 0, z: 0, up }]
    expect(decode(packPoints(source, { position: 0, up: 2 }).ups)).toEqual([1, 1, 2, 50, 0, 0, -12, 0, 0, 0, 0, 0])
  })

  it('keeps ups through a loop, where y changes sign', () => {
    const loop = Array.from({ length: 40 }, (_, i) => ({ x: i, y: 0, z: 0, up: { x: Math.sin(i / 3), y: Math.cos(i / 3), z: 0 } }))
    const precision = { position: 0, up: 2 }
    expect(unpackPoints(packPoints(loop, precision))).toEqual(roundPoints(loop, precision))
  })

  it('keeps 6 significant digits of everything else and drops float dust', () => {
    const rounded = roundNumbers({ a: 0.123456789, b: [123456.789, -1.11e-16], c: 'kept', d: { e: 98765.4321 } })
    expect(rounded).toEqual({ a: 0.123457, b: [123457, 0], c: 'kept', d: { e: 98765.4 } })
    expect(Object.is(roundNumbers(-1e-12), 0)).toBe(true)
  })
})

describe('packed walls', () => {
  it.each([...GYM_WALLS, ...JUNGLE_WALLS].map((w) => [w.id, w] as const))('%s comes back with its far corner within 0.1 of where it was built', (_id, wall) => {
    const [back] = unpackWalls([packWall(wall)])
    expect(back).toMatchObject({ ...wall, right: {}, up: {} })
    for (const axis of ['x', 'y', 'z'] as const) {
      const corner = (w: typeof wall) => w.origin[axis] + w.right[axis] * w.width + w.up[axis] * w.height
      expect(Math.abs(corner(back) - corner(wall))).toBeLessThan(0.1)
    }
  })
})
