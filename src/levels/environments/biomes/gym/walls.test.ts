import { describe, expect, it } from 'vitest'
import { HALL, PIECES, STAR, pieceAxes, toWorld } from './blockout'
import { GYM_SCALE } from './scale'
import { GYM_WALLS, chordOf } from './walls'

const cross = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})

describe('gym walls', () => {
  it('stand a profile’s chord off far enough that no panel comes through it', () => {
    const c = chordOf([{ len: 5, angle: 0 }, { len: 7, angle: 12 }, { len: 6, angle: 0 }])
    // The overhang's lip (y ≈ 11.85, 1.46 m out) is the furthest in front of the chord.
    expect(c.forward).toBeCloseTo(7 * Math.sin((12 * Math.PI) / 180), 6)
    expect(c.standoff).toBeGreaterThan(0.4)
    expect(chordOf([{ len: 10, angle: 0 }]).standoff).toBe(0)
  })

  it.each(GYM_WALLS.filter((w) => !w.perch).map((w) => [w.id, w] as const))('%s faces into the hall from its wall, inside its walls', (_id, w) => {
    const piece = PIECES.find((p) => w.id.startsWith(p.id))!
    const { facing } = pieceAxes(piece.rot)
    const n = cross(w.right, w.up)
    expect(n.x * facing.x + n.z * facing.z).toBeGreaterThan(0.9)
    for (const [u, v] of [[0, 0], [w.width, 0], [0, w.height], [w.width, w.height]]) {
      const p = { x: w.origin.x + w.right.x * u + w.up.x * v, z: w.origin.z + w.right.z * u + w.up.z * v, y: w.origin.y + w.up.y * v }
      expect(Math.abs(p.x)).toBeLessThanOrEqual((HALL.w / 2) * GYM_SCALE)
      expect(Math.abs(p.z)).toBeLessThanOrEqual((HALL.d / 2) * GYM_SCALE)
      expect(p.y).toBeLessThanOrEqual(HALL.h * GYM_SCALE)
    }
  })

  it('have perches: the roof deck over Alaska’s top (#948), facing down inside the hall, and the cave’s boulder walls (#2141)', () => {
    const perches = GYM_WALLS.filter((w) => w.perch)
    expect(perches.map((w) => w.id)).toEqual(['roof-alaska', 'north-piers', 'b-training', 'b-training-n'])
    const [roof, piers, back, north] = perches
    expect(cross(piers.right, piers.up).x).toBe(1)
    expect(cross(roof.right, roof.up)).toEqual({ x: 0, y: -1, z: 0 })
    expect(roof.origin.y).toBe(HALL.h * GYM_SCALE)
    for (const [u, v] of [[0, 0], [roof.width, roof.height]]) {
      expect(Math.abs(roof.origin.x + roof.right.x * u)).toBeLessThanOrEqual((HALL.w / 2) * GYM_SCALE)
      expect(Math.abs(roof.origin.z + roof.up.z * v)).toBeLessThanOrEqual((HALL.d / 2) * GYM_SCALE)
    }
    // The cave's back wall faces out of the cave at the hall, its north wall across the cave toward the south.
    expect(cross(back.right, back.up).z).toBeGreaterThan(0.5)
    expect(cross(north.right, north.up).x).toBeGreaterThan(0.5)
  })

  it('leave the Starr’s star clear', () => {
    const star = toWorld(STAR.centre)
    for (const w of GYM_WALLS.filter((s) => s.id.startsWith('w-starr'))) {
      const along = (star.x - w.origin.x) * w.right.x + (star.z - w.origin.z) * w.right.z
      expect(along < -STAR.radius * GYM_SCALE || along > w.width + STAR.radius * GYM_SCALE).toBe(true)
    }
  })
})
