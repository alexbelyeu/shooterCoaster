import { describe, expect, it } from 'vitest'
import { TARGET_AHEAD, meetsGround, targetAhead } from './groundHit.hot'

const v = (x: number, y: number, z = 0) => ({ x, y, z })
const flat = () => 0
/** A 1:1 hillside climbing from x = 100, a cliff at x = 300 up to 400, then level. */
const hill = (x: number) => (x < 100 ? 0 : x < 300 ? x - 100 : 400)

describe('where a miss meets the ground', () => {
  const at = v(0, 0)

  it('lands on flat ground where its line crosses it', () => {
    expect(meetsGround(v(0, 50), v(100, -50), flat, -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(50, 1)
    expect(at.y).toBeCloseTo(0, 1)
  })

  it('lands on the face of a steep slope, not at its foot or behind it', () => {
    expect(meetsGround(v(0, 60), v(420, 60), hill, -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(160, 1)
    expect(meetsGround(v(250, 200), v(420, 200), hill, -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(300, 1)
  })

  it('catches a hill the whole step passes through: a slow frame moves 420 units', () => {
    const ridge = (x: number) => (x > 180 && x < 220 ? 80 : 0)
    expect(meetsGround(v(0, 40), v(420, 40), ridge, -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(180, 1)
  })

  it('a graze over the crest flies on; a hair lower lands', () => {
    const crest = (x: number) => Math.max(0, 30 - Math.abs(x - 100) * 0.1)
    expect(meetsGround(v(0, 30.5), v(200, 30.5), crest, -Infinity, at)).toBe(false)
    expect(meetsGround(v(0, 29), v(200, 29), crest, -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(90, 1)
  })

  it('a bullet that starts below meets nothing on its way out, and lands the next time it comes down', () => {
    expect(meetsGround(v(0, -20), v(100, 60), flat, -Infinity, at)).toBe(false)
    expect(meetsGround(v(0, -20), v(100, -60), flat, -Infinity, at)).toBe(false)
    const ridges = (x: number) => (x < 40 || x > 160 ? 50 : 0)
    expect(meetsGround(v(0, 20), v(200, 20), ridges, -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(160, 1)
  })

  it('lands on water over lower ground, and on ground that stands out of it', () => {
    const shore = (x: number) => (x < 100 ? -40 : 30)
    expect(meetsGround(v(0, 50), v(80, -30), shore, 0, at)).toBe(true)
    expect(at.y).toBeCloseTo(0, 1)
    expect(meetsGround(v(80, 20), v(150, 10), shore, 0, at)).toBe(true)
    expect(at.x).toBeCloseTo(100, 1)
  })

  it('stops at a wall: ground with no top', () => {
    expect(meetsGround(v(0, 50), v(200, 60), (x) => (x > 120 ? Infinity : 0), -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(120, 1)
  })

  it('two frames find the landing one would', () => {
    expect(meetsGround(v(0, 50), v(49.9, 0.1), flat, -Infinity, at)).toBe(false)
    expect(meetsGround(v(49.9, 0.1), v(100, -50), flat, -Infinity, at)).toBe(true)
    expect(at.x).toBeCloseTo(50, 1)
  })
})

describe('targetAhead', () => {
  const target = (x: number, y: number) => ({ radiusSq: 100, getPosition: () => v(x, y) })

  it('sees a target on the line and near, not one beside it, behind or far past', () => {
    const dir = v(1, 0)
    expect(targetAhead(v(0, 0), dir, [target(200, 5)], 1)).toBe(true)
    expect(targetAhead(v(0, 0), dir, [target(200, 14)], 1)).toBe(false)
    expect(targetAhead(v(0, 0), dir, [target(200, 14)], 1.5)).toBe(true)
    expect(targetAhead(v(0, 0), dir, [target(-50, 0), target(TARGET_AHEAD + 20, 0)], 1)).toBe(false)
  })
})
