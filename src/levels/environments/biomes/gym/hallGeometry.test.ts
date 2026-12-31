import { describe, expect, it } from 'vitest'
import { Vector3, type BufferGeometry } from 'three'
import { FLAME, HALL, PIT, toWorld } from './blockout'
import { GYM_SCALE } from './scale'
import { HEADWALL_FACE, gymFloor } from './config'
import { buildHall, holdGeometry } from './hallGeometry'
import { rides } from './rides'
import { goldenTargetPosition, GOLDEN_TARGET_HIT_RADIUS } from '@/entities/enemies/goldenTarget'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { scatterOn } from './holds'

const hall = buildHall()
const triangles = (g: BufferGeometry) => g.attributes.position.count / 3

describe('the Climbing Gym hall', () => {
  it('floor: the main floor at 0, the Starr pit 2.45 m down', () => {
    const inPit = toWorld({ x: (PIT.minX + PIT.maxX) / 2, y: 0, z: 20 })
    const onFloor = toWorld({ x: 40, y: 0, z: 20 })
    expect(gymFloor(inPit.x, inPit.z)).toBeCloseTo(-2.45 * GYM_SCALE)
    expect(gymFloor(onFloor.x, onFloor.z)).toBe(0)
  })

  it('stays in and round the hall, with finite positions, inside the triangle budget', () => {
    let bad = 0
    let outside = 0
    const half = (HALL.w / 2 + 12) * GYM_SCALE
    for (const g of [hall.solid, hall.light, hall.glass]) {
      const a = g.attributes.position.array
      for (let i = 0; i < a.length; i += 3) {
        if (!Number.isFinite(a[i]) || !Number.isFinite(a[i + 1]) || !Number.isFinite(a[i + 2])) bad++
        if (Math.abs(a[i]) > half || Math.abs(a[i + 2]) > half || a[i + 1] > (HALL.h + 1) * GYM_SCALE) outside++
      }
    }
    expect(bad).toBe(0)
    expect(outside).toBe(0)
    const holdTriangles = hall.holds.matrices.length * triangles(holdGeometry())
    expect(triangles(hall.solid) + triangles(hall.light) + triangles(hall.glass) + holdTriangles).toBeLessThan(120_000)
  })

  it('paints every vertex', () => {
    expect(hall.solid.attributes.color.count).toBe(hall.solid.attributes.position.count)
  })

  it('paints the Flame as its note has it: red and white only round its foot, grey and purple above, in sheets (#3178)', () => {
    const p = hall.solid.attributes.position
    const c = hall.solid.attributes.color
    const [lo, hi] = [-1, 1].map((s) => toWorld({ x: FLAME.piece.x + s * FLAME.halfX, y: 0, z: FLAME.piece.z + s * FLAME.halfZ }))
    const top = FLAME.top * GYM_SCALE
    let red = 0
    const paints = new Set<string>()
    for (let i = 0; i < p.count; i++) {
      if (p.getX(i) < lo.x || p.getX(i) > hi.x || p.getZ(i) < lo.z || p.getZ(i) > hi.z || p.getY(i) < top - 1 || p.getY(i) > top + GYM_SCALE * 0.1) continue
      if (c.getX(i) > 3 * c.getY(i) && c.getX(i) > 3 * c.getZ(i)) red++
      paints.add([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v.toFixed(3)).join())
    }
    expect(red).toBe(0)
    expect(paints.size).toBeGreaterThan(40)
  })

  it('draws no hold face that looks into its wall', () => {
    expect(triangles(holdGeometry())).toBe(12)
  })

  it('studs the climbing faces with holds', () => {
    expect(hall.holds.matrices.length).toBeGreaterThan(800)
    expect(hall.holds.colors).toHaveLength(hall.holds.matrices.length)
  })

  it('keeps the headwall and its holds behind the golden target it passes (#2296)', () => {
    const { track, goldenTarget } = rides.level6
    const table = buildArcTable(createTrackCurve(track))
    const spot = goldenTargetPosition(table, rideProfile(table, rideModel(track, table), RUN_SECONDS), goldenTarget!, new Vector3())
    const p = hall.solid.attributes.position
    const point = new Vector3()
    let nearest = Infinity
    for (let i = 0; i < p.count; i++) nearest = Math.min(nearest, point.fromBufferAttribute(p, i).distanceTo(spot))
    for (const m of hall.holds.matrices) nearest = Math.min(nearest, point.setFromMatrixPosition(m).distanceTo(spot))
    expect(nearest).toBeGreaterThan(GOLDEN_TARGET_HIT_RADIUS)
    expect(toWorld({ x: 0, y: 0, z: HALL.d - HEADWALL_FACE }).z).toBeGreaterThan(spot.z + GOLDEN_TARGET_HIT_RADIUS / 2)
  })

  it('has holds within reach of the car from the climb up Alaska to the drop beside the Shield (#2732)', () => {
    const curve = createTrackCurve(rides.level6.track)
    const hold = new Vector3()
    for (const t of [0.43, 0.44, 0.45, 0.52, 0.535, 0.55]) {
      const car = curve.getPointAt(t)
      const near = hall.holds.matrices.filter((m) => hold.setFromMatrixPosition(m).distanceTo(car) < 3 * GYM_SCALE)
      expect(near.length, `at ${t}`).toBeGreaterThanOrEqual(12)
    }
  })

  it("gives the solid its faces' normals, wound to face out: its sky light is read per vertex (#1153)", () => {
    const p = hall.solid.attributes.position
    const n = hall.solid.attributes.normal
    const a = new Vector3()
    const b = new Vector3()
    const c = new Vector3()
    const face = new Vector3()
    let worst = 1
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i)
      b.fromBufferAttribute(p, i + 1)
      c.fromBufferAttribute(p, i + 2)
      face.subVectors(c, b).cross(a.sub(b))
      if (face.lengthSq() === 0) continue
      face.normalize()
      for (let k = 0; k < 3; k++) worst = Math.min(worst, face.dot(a.fromBufferAttribute(n, i + k)))
    }
    expect(worst).toBeGreaterThan(0.9999)
  })
})

describe('scatterOn', () => {
  // A 2 × 2 m square facing +z, and the same square wound to face −z.
  const front = [0, 0, 0, 2, 0, 0, 2, 2, 0, 0, 0, 0, 2, 2, 0, 0, 2, 0]
  const back = [0, 0, 0, 2, 2, 0, 2, 0, 0, 0, 0, 0, 0, 2, 0, 2, 2, 0]

  it('places density × area points on accepted faces, the same for a seed', () => {
    const pts = scatterOn(front, (_x, _y, z) => z > 0, 5, 1)
    expect(pts).toHaveLength(20)
    expect(pts.every((p) => p.x >= 0 && p.x <= 2 && p.y >= 0 && p.y <= 2 && p.z === 0 && p.nz === 1)).toBe(true)
    expect(scatterOn(front, () => true, 5, 1)).toEqual(pts)
  })

  it('skips rejected faces', () => {
    expect(scatterOn(back, (_x, _y, z) => z > 0, 5, 1)).toHaveLength(0)
  })
})
