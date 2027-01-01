import { describe, expect, it } from 'vitest'
import { packWall, roundNumbers, unpackWalls } from '@/levels/rideData'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { TEMPLE, TEMPLE_SITE, TEMPLE_PASSAGE } from './config'
import { tierHalfWidth } from './templeGeometry'
import { CRAWL } from '@/entities/enemies/templeSpiderMotion'
import { onTemple, RUIN_BURY, RUIN_DEPTH } from './jungleLayout'
import { JUNGLE_WALLS, RUIN_SIZE, RUINS } from './walls'

const at = (wall: (typeof JUNGLE_WALLS)[number], fu: number, fv: number) => wallPoint(wall, fu * wall.width, fv * wall.height, 0, { x: 0, y: 0, z: 0 })
const FRACTIONS = [0, 0.25, 0.5, 0.75, 1]
const PASSAGE_WALLS = JUNGLE_WALLS.filter((w) => w.id.startsWith('passage'))
const TEMPLE_WALLS = JUNGLE_WALLS.filter((w) => !w.id.startsWith('ruin') && !w.id.startsWith('passage'))
/** The faces the ride goes through (#1238): round and over the passage's doors. */
const DOOR_WALLS = TEMPLE_WALLS.filter((w) => /^(east|west)-/.test(w.id))
const RUIN_WALLS = JUNGLE_WALLS.filter((w) => w.id.startsWith('ruin'))
/** How far `Decorations.tsx` `ruinWallsGeometry` laps a ruin's stacks past its ends, and shifts each in or out. */
const STACK = { lap: 1, shift: 2 }
const curve = createTrackCurve(shippedLevel('level8').track)

describe("the temple's walls (#1195)", () => {
  it('ship with level 8, with its ruins (regenerate with `node scripts/gen-ride-levels.mjs level8`)', () => {
    expect(shippedLevel('level8').walls).toEqual(unpackWalls(roundNumbers(JUNGLE_WALLS, 4).map(packWall)))
    expect(RUIN_WALLS).toHaveLength(RUINS.length)
  })

  it('face out of the temple and up its steps', () => {
    for (const wall of TEMPLE_WALLS) {
      const n = wallNormal(wall)
      const mid = at(wall, 0.5, 0.5)
      expect(n.x * (mid.x - TEMPLE_SITE.x) + n.z * (mid.z - TEMPLE_SITE.z), wall.id).toBeGreaterThan(0)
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
          const tier = Math.min(TEMPLE.tiers - 1, Math.floor((p.y - TEMPLE_SITE.y) / h - 1e-6))
          const d = ((p.x - TEMPLE_SITE.x) * n.x + (p.z - TEMPLE_SITE.z) * n.z) / flat
          worst = Math.max(worst, Math.abs(d - tierHalfWidth(Math.max(0, tier))))
        }
      }
    }
    expect(worst).toBeLessThanOrEqual(inset / 2 + 1e-6)
  })

  it('stand well clear of the ride, but for the faces it rides through (#1238)', () => {
    const nearest = (walls: typeof JUNGLE_WALLS) => {
      let d = Infinity
      for (let i = 0; i <= 2000; i++) {
        const q = curve.getPointAt(i / 2000)
        for (const wall of walls) {
          for (const fu of FRACTIONS) {
            for (const fv of FRACTIONS) {
              const p = at(wall, fu, fv)
              d = Math.min(d, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z))
            }
          }
        }
      }
      return d
    }
    expect(DOOR_WALLS).toHaveLength(6)
    expect(nearest(TEMPLE_WALLS.filter((w) => !DOOR_WALLS.includes(w)))).toBeGreaterThan(250)
    expect(nearest(DOOR_WALLS)).toBeGreaterThan(TEMPLE_PASSAGE.halfWidth)
  })
})

describe("the passage's walls (#1238)", () => {
  it('line both sides of the rails through the temple, facing them, a spider on either well clear of the car', () => {
    expect(PASSAGE_WALLS).toHaveLength(2)
    for (const wall of PASSAGE_WALLS) {
      const n = wallNormal(wall)
      expect(n.y, wall.id).toBeCloseTo(0)
      for (const fu of [0.1, 0.5, 0.9]) {
        // The spider's spot, a standoff off the plane, against the nearest of the ride
        const p = wallPoint(wall, fu * wall.width, wall.height / 2, CRAWL.standoff, { x: 0, y: 0, z: 0 })
        let best = { d: Infinity, x: 0, z: 0 }
        for (let i = 0; i <= 4000; i++) {
          const q = curve.getPointAt(i / 4000)
          const d = Math.hypot(p.x - q.x, p.z - q.z)
          if (d < best.d) best = { d, x: q.x - p.x, z: q.z - p.z }
        }
        expect(best.d, wall.id).toBeGreaterThan(TEMPLE_PASSAGE.halfWidth - 10)
        expect(best.d, wall.id).toBeLessThan(TEMPLE_PASSAGE.halfWidth)
        // Facing the rails
        expect(n.x * best.x + n.z * best.z, wall.id).toBeGreaterThan(0)
      }
    }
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

  it('run down into the ground under their whole footprint: none floats over a hillside', () => {
    for (const wall of (shippedLevel('level8').walls ?? []).filter((w) => w.id.startsWith('ruin'))) {
      let drop = -Infinity
      for (let i = 0; i <= 64; i++) {
        for (let j = 0; j <= 8; j++) {
          const p = wallPoint(wall, -STACK.lap + (i / 64) * (wall.width + 2 * STACK.lap), 0, STACK.shift - (j / 8) * (RUIN_DEPTH + 2 * STACK.shift), { x: 0, y: 0, z: 0 })
          drop = Math.max(drop, wall.origin.y - ground(p.x, p.z))
        }
      }
      expect(drop, wall.id).toBeLessThan(RUIN_BURY)
    }
  })

  it("stand clear of the temple: no masonry in its stone, no spider on a hidden end (#1247)", () => {
    for (const wall of RUIN_WALLS) {
      for (let k = 0; k <= 32; k++) {
        for (const out of [0, CRAWL.standoff / 2, CRAWL.standoff]) {
          const p = wallPoint(wall, (k / 32) * wall.width, 0, out, { x: 0, y: 0, z: 0 })
          expect(onTemple(p.x, p.z), wall.id).toBe(false)
        }
      }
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
