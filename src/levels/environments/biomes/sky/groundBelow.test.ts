import { describe, expect, it } from 'vitest'
import { GROUND, paintGroundBelow, riverCourse, seaward, texelWorld, townRoofs } from './groundBelow'

describe('the world under the cloud sea (#1400)', () => {
  const px = paintGroundBelow()
  const n = GROUND.texels
  const rgbAt = (x: number, z: number) => {
    const i = Math.round((x / GROUND.size + 0.5) * n - 0.5)
    const j = Math.round((-z / GROUND.size + 0.5) * n - 0.5)
    const o = (j * n + i) * 4
    return [px[o], px[o + 1], px[o + 2]]
  }

  it('maps its texels onto the plane under the hole, row 0 the south edge', () => {
    expect(texelWorld(0, 0)[0]).toBeLessThan(0)
    expect(texelWorld(0, 0)[1]).toBeGreaterThan(0)
    expect(texelWorld(n - 1, n - 1)[1]).toBeLessThan(0)
    expect(px.length).toBe(n * n * 4)
  })

  it('has sea past the coast to the south-east and land under the hole', () => {
    let sea = 0
    for (let j = 0; j < n; j += 8) for (let i = 0; i < n; i += 8) if (seaward(...texelWorld(i, j)) > 0) sea++
    const share = sea / (n / 8) ** 2
    expect(share).toBeGreaterThan(0.1)
    expect(share).toBeLessThan(0.45)
    expect(seaward(0, 0)).toBeLessThan(-1000)
    const [r, , b] = rgbAt(6000, 6000)
    expect(b).toBeGreaterThan(r)
    const [fr, fg, fb] = rgbAt(0, 0)
    expect(fg).toBeGreaterThan(fb)
    expect(fr + fg + fb).toBeGreaterThan(150)
  })

  it('runs its river inland to the coast and sets a town of roofs on land beside its mouth', () => {
    const course = riverCourse()
    const inland = course.filter((p) => seaward(p.x, p.z) < 0)
    expect(inland.length).toBeGreaterThan(course.length * 0.7)
    expect(course.some((p) => seaward(p.x, p.z) > 0)).toBe(true)
    const roofs = townRoofs()
    expect(roofs.length).toBeGreaterThan(30)
    for (const r of roofs) expect(seaward(r.x, r.z)).toBeLessThan(0)
  })
})
