import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { TEMPLE } from './config'
import { tierHalfWidth } from './templeGeometry'
import { JUNGLE_WALLS } from './walls'

const at = (wall: (typeof JUNGLE_WALLS)[number], fu: number, fv: number) => wallPoint(wall, fu * wall.width, fv * wall.height, 0, { x: 0, y: 0, z: 0 })
const FRACTIONS = [0, 0.25, 0.5, 0.75, 1]

describe("the temple's walls (#1195)", () => {
  it('ships with level 8', () => {
    expect(shippedLevel('level8').walls).toEqual(JUNGLE_WALLS.map((w) => expect.objectContaining({ id: w.id })))
  })

  it('face out of the temple and up its steps', () => {
    for (const wall of JUNGLE_WALLS) {
      const n = wallNormal(wall)
      const mid = at(wall, 0.5, 0.5)
      expect(n.x * (mid.x - TEMPLE.x) + n.z * (mid.z - TEMPLE.z), wall.id).toBeGreaterThan(0)
      expect(n.y, wall.id).toBeGreaterThan(0.3)
    }
  })

  it('lie on the stepped faces: never further from a step than half its inset', () => {
    const h = TEMPLE.tierHeight
    const inset = tierHalfWidth(0) - tierHalfWidth(1)
    let worst = 0
    for (const wall of JUNGLE_WALLS) {
      const n = wallNormal(wall)
      const flat = Math.hypot(n.x, n.z)
      for (const fu of FRACTIONS) {
        for (const fv of FRACTIONS) {
          const p = at(wall, fu, fv)
          const tier = Math.min(TEMPLE.tiers - 1, Math.floor((p.y - TEMPLE.ground) / h - 1e-6))
          // Out from the temple's axis along the face's horizontal normal.
          const d = ((p.x - TEMPLE.x) * n.x + (p.z - TEMPLE.z) * n.z) / flat
          worst = Math.max(worst, Math.abs(d - tierHalfWidth(Math.max(0, tier))))
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(inset / 2 + 1e-6)
  })

  it('stand well clear of the ride', () => {
    const curve = createTrackCurve(shippedLevel('level8').track)
    let nearest = Infinity
    for (let i = 0; i <= 2000; i++) {
      const q = curve.getPointAt(i / 2000)
      for (const wall of JUNGLE_WALLS) {
        for (const fu of FRACTIONS) {
          for (const fv of FRACTIONS) {
            const p = at(wall, fu, fv)
            nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))
          }
        }
      }
    }
    expect(nearest).toBeGreaterThan(300)
  })
})
