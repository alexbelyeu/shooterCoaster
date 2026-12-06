import { describe, expect, it } from 'vitest'
import { createRng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import { placeSpill, spillSlots, type SpillRing } from './spill'

const RING: SpillRing = { x: 100, y: 80, z: -50, radius: 80, dirX: 1, dirZ: 0 }

/** The smallest angle (degrees) between two members seen from `eye`. */
function closestApart(eye: Vec3, points: readonly Vec3[]): number {
  const dirs = points.map((p) => {
    const d = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z)
    return { x: (p.x - eye.x) / d, y: (p.y - eye.y) / d, z: (p.z - eye.z) / d }
  })
  let closest = 180
  for (let i = 0; i < dirs.length; i++) {
    for (let j = i + 1; j < dirs.length; j++) {
      const dot = dirs[i].x * dirs[j].x + dirs[i].y * dirs[j].y + dirs[i].z * dirs[j].z
      closest = Math.min(closest, (Math.acos(Math.min(1, dot)) * 180) / Math.PI)
    }
  }
  return closest
}

describe('placeSpill', () => {
  const rng = createRng(1337)
  const slots = spillSlots(9, 0, rng)
  const second = spillSlots(9, 1, rng)

  it('flies each member out from the rim of the upper half', () => {
    const placed = placeSpill(RING, slots, { x: 1100, y: 120, z: -50 })
    const fromRim = placed.map(({ from }) => Math.hypot(from.x - RING.x, from.y - RING.y))
    expect(Math.min(...fromRim)).toBeCloseTo(RING.radius)
    expect(Math.max(...fromRim)).toBeCloseTo(RING.radius)
    expect(Math.min(...placed.map(({ from }) => from.y))).toBeGreaterThan(RING.y)
  })

  it('flings both handfuls toward a rider a kilometre off, wider apart than an aim-assist circle from any side', () => {
    // Level 1's rider sees the wheel ~1000 units off from the second lift; the aim-assist circle there is ~4.4° (44 px of 720).
    let closest = 180
    for (let k = 0; k < 16; k++) {
      const heading = (k / 16) * 2 * Math.PI
      const eye = { x: RING.x + Math.cos(heading) * 1000, y: 140, z: RING.z + Math.sin(heading) * 1000 }
      const both = [...placeSpill(RING, slots, eye), ...placeSpill(RING, second, eye)]
      closest = Math.min(closest, closestApart(eye, both.map((p) => p.position)))
    }
    expect(closest).toBeGreaterThan(4.4)
  })

  it('stays clear of a rider close by', () => {
    const eye = { x: RING.x + 200, y: 100, z: RING.z }
    const centre = placeSpill(RING, [{ angle: Math.PI / 2, out: 0 }], eye)[0].position
    expect(Math.hypot(centre.x - eye.x, centre.z - eye.z)).toBeGreaterThanOrEqual(149)
  })
})
