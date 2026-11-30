import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { TEMPLE } from './config'
import { tierHalfWidth } from './templeGeometry'
import { CRAWL } from '@/entities/enemies/templeSpiderMotion'
import { JUNGLE_WALLS, RUIN_SIZE, RUINS } from './walls'

const at = (wall: (typeof JUNGLE_WALLS)[number], fu: number, fv: number) => wallPoint(wall, fu * wall.width, fv * wall.height, 0, { x: 0, y: 0, z: 0 })
const FRACTIONS = [0, 0.25, 0.5, 0.75, 1]
const TEMPLE_WALLS = JUNGLE_WALLS.filter((w) => !w.id.startsWith('ruin'))
const RUIN_WALLS = JUNGLE_WALLS.filter((w) => w.id.startsWith('ruin'))
const curve = createTrackCurve(shippedLevel('level8').track)

describe("the temple's walls (#1195)", () => {
  it('ships with level 8, with its ruins', () => {
    expect(shippedLevel('level8').walls).toEqual(JUNGLE_WALLS.map((w) => expect.objectContaining({ id: w.id })))
    expect(RUIN_WALLS).toHaveLength(RUINS.length)
  })

  it('face out of the temple and up its steps', () => {
    for (const wall of TEMPLE_WALLS) {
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
    for (const wall of TEMPLE_WALLS) {
      const n = wallNormal(wall)
      const flat = Math.hypot(n.x, n.z)
      for (const fu of FRACTIONS) {
        for (const fv of FRACTIONS) {
          const p = at(wall, fu, fv)
          const tier = Math.min(TEMPLE.tiers - 1, Math.floor((p.y - TEMPLE.ground) / h - 1e-6))
          const d = ((p.x - TEMPLE.x) * n.x + (p.z - TEMPLE.z) * n.z) / flat
          worst = Math.max(worst, Math.abs(d - tierHalfWidth(Math.max(0, tier))))
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(inset / 2 + 1e-6)
  })

  it('stand well clear of the ride', () => {
    let nearest = Infinity
    for (let i = 0; i <= 2000; i++) {
      const q = curve.getPointAt(i / 2000)
      for (const wall of TEMPLE_WALLS) {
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

describe('the ruin walls beside the valley (#1195)', () => {
  const ground = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))

  it("keep a spider's whole face above the ground: never more than `sink` of it buried, on the face or at its standoff", () => {
    for (const wall of RUIN_WALLS) {
      let worst = -Infinity
      for (let k = 0; k <= 32; k++) {
        for (const out of [0, CRAWL.standoff / 2, CRAWL.standoff]) {
          const p = wallPoint(wall, (k / 32) * wall.width, 0, out, { x: 0, y: 0, z: 0 })
          worst = Math.max(worst, ground(p.x, p.z) - p.y)
        }
      }
      expect(worst, wall.id).toBeLessThanOrEqual(RUIN_SIZE.sink + 0.5)
    }
  })

  it('face the ride and stand clear of it', () => {
    let nearest = Infinity
    for (const [i, wall] of RUIN_WALLS.entries()) {
      const n = wallNormal(wall)
      const mid = at(wall, 0.5, 0.5)
      const q = curve.getPointAt(RUINS[i].t)
      expect(n.x * (q.x - mid.x) + n.z * (q.z - mid.z), wall.id).toBeGreaterThan(0)
      for (let j = 0; j <= 2000; j++) {
        const r = curve.getPointAt(j / 2000)
        for (const fu of FRACTIONS) {
          for (const fv of FRACTIONS) {
            const p = at(wall, fu, fv)
            nearest = Math.min(nearest, Math.hypot(p.x - r.x, p.z - r.z))
          }
        }
      }
    }
    expect(nearest).toBeGreaterThan(RUIN_SIZE.height / 2)
  })
})
