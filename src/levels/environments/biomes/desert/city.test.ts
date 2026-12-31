import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { HOLES, offSinkhole } from '@/entities/bosses/scorpionSinkhole'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { buildTrackIndex } from '../../shared/trackClearance'
import { HOUSE, HOUSE_DOWN, HOUSE_RADIUS, JETTY, jettyObstacles, jettyScreens, layoutCity, layoutHouses, layoutJetties, layoutRoofs, MINARET, PLOUGHING, ROOF } from './city'
import { broughtDown, jettyHides, ploughedThrough } from './city.hot'
import { desertObstacles, layoutDesert } from './desertLayout'

const curve = createTrackCurve(shippedLevel('level2').track)
const track = buildArcTable(curve)
const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
const groundFn = drawnTerrain('desert', createHeightFunction('desert', trackSamples), trackSamples).surface
/** How far the widest block's corner reaches, at width 1. */
const REACH = Math.max(...MINARET.map(({ size }) => Math.hypot(size[0], size[2]) / 2))
const city = layoutCity(groundFn, track).map((matrix) => ({ matrix, x: matrix.elements[12], z: matrix.elements[14], r: REACH * new THREE.Vector3().setFromMatrixColumn(matrix, 0).length() }))

describe('the buried city (level 2, #2509)', () => {
  it('stands clear of the whole ride, the sinkholes and the landmarks', () => {
    const index = buildTrackIndex(track)
    const landmarks = desertObstacles(layoutDesert(groundFn, track).mesas)
    for (const t of city) {
      expect(index.near(t.x, t.z, t.r + 50)).toBe(false)
      expect(offSinkhole(t)).toBe(true)
      for (const l of landmarks) expect(Math.hypot(l.x - t.x, l.z - t.z)).toBeGreaterThan(l.r + t.r)
    }
  })

  it('stands each tower in the sand, its foot out of sight', () => {
    const [{ pos, size }] = MINARET
    for (const t of city) {
      for (const sx of [-0.5, 0.5]) {
        for (const sz of [-0.5, 0.5]) {
          const foot = new THREE.Vector3(sx * size[0], pos[1] - size[1] / 2, sz * size[2]).applyMatrix4(t.matrix)
          expect(foot.y).toBeLessThan(groundFn(foot.x, foot.z))
        }
      }
    }
  })
})

describe("the city's houses by a long chain (level 2, #2902)", () => {
  const landmarks = desertObstacles(layoutDesert(groundFn, track).mesas)
  const houses = layoutHouses(groundFn, track, [...landmarks, ...jettyObstacles(layoutJetties(track))])

  it('stand clear of the whole ride, the sinkholes, the landmarks and each other', () => {
    expect(houses.length).toBeGreaterThan(80)
    const index = buildTrackIndex(track)
    houses.forEach(({ elements: e }, i) => {
      const [x, z] = [e[12], e[14]]
      expect(index.near(x, z, HOUSE_RADIUS)).toBe(false)
      expect(offSinkhole({ x, z })).toBe(true)
      for (const l of landmarks) expect(Math.hypot(l.x - x, l.z - z)).toBeGreaterThan(l.r)
      for (const o of houses.slice(0, i)) expect(Math.hypot(o.elements[12] - x, o.elements[14] - z)).toBeGreaterThan(2 * HOUSE_RADIUS)
    })
  })

  it('lie wholly under the sand until their milestone, and stand rooted in it after', () => {
    const corner = new THREE.Vector3()
    for (const house of houses) {
      for (const { pos, size } of HOUSE) {
        for (let k = 0; k < 8; k++) {
          corner.set(pos[0] + (k & 1 ? 0.5 : -0.5) * size[0], pos[1] + (k & 2 ? 0.5 : -0.5) * size[1], pos[2] + (k & 4 ? 0.5 : -0.5) * size[2]).applyMatrix4(house)
          const ground = groundFn(corner.x, corner.z)
          expect(corner.y - HOUSE_DOWN).toBeLessThan(ground)
          if (size === HOUSE[0].size && !(k & 2)) expect(corner.y).toBeLessThan(ground)
        }
      }
    }
  })
})

describe('the old town the final lift climbs through (level 2, #2946)', () => {
  const jetties = layoutJetties(track)
  const roofs = layoutRoofs(track)
  /** The blocks of the buildings at `matrices` that hold the world point (x, y, z), grown by `gap`. */
  const holding = (matrices: readonly THREE.Matrix4[], blocks: typeof JETTY, [x, y, z]: readonly number[], gap: number) =>
    matrices.flatMap((matrix) => {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(matrix.clone().invert())
      return blocks.filter(({ pos, size }) => [p.x, p.y, p.z].every((v, i) => Math.abs(v - pos[i]) < size[i] / 2 + gap))
    })

  it('keeps every storey at the car\'s height or lower, so none hangs across the boss\'s bar or his fall (#3246)', () => {
    for (const { pos, size } of JETTY) expect(pos[1] + size[1] / 2).toBeLessThanOrEqual(0)
  })

  it('leaves the car its room: nothing within 50 of its line beside the jetties, nor within 35 of it over the roofs', () => {
    for (let i = 0; i < track.count; i++) {
      const at = [track.x[i], track.y[i], track.z[i]]
      expect(holding(jetties, JETTY, at, 50)).toEqual([])
      expect(holding(roofs, ROOF, at, 35)).toEqual([])
    }
  })

  it('hides nothing of the sinkhole while the scorpion is fought there', () => {
    const [hole] = HOLES
    const ground = groundFn(hole.x, hole.z)
    // From the dive's burst (47 s) until the rider is past it (50.5 s).
    for (let share = 0.888; share < 0.912; share += 0.002) {
      const i = track.s.findIndex((s) => s >= share * track.length)
      for (let k = 0; k <= 1; k += 0.005) {
        const at = [track.x[i] + (hole.x - track.x[i]) * k, track.y[i] + 15 + (ground - track.y[i] - 15) * k, track.z[i] + (hole.z - track.z[i]) * k]
        expect(holding(jetties, JETTY, at, 0)).toEqual([])
        expect(holding(roofs, ROOF, at, 0)).toEqual([])
      }
    }
  })

  it('hides what stands behind it from the rider, not what is in front of it, beside it or over it (#2973)', () => {
    const screens = jettyScreens(jetties)
    const [jetty] = jetties
    const world = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(jetty)
    const eye = world(0, 15, -300)
    expect(jettyHides(screens, JETTY, eye, world(105, -200, 200), 0)).toBe(true)
    expect(jettyHides(screens, JETTY, eye, world(105, -60, -100), 0)).toBe(false)
    expect(jettyHides(screens, JETTY, eye, world(-60, -100, 200), 0)).toBe(false)
    expect(jettyHides(screens, JETTY, eye, world(105, 40, 200), 0)).toBe(false)
    expect(jettyHides(screens, JETTY, eye, world(105, 40, 200), 40)).toBe(true)
  })

  it('stands on the ground, clear of the sinkholes', () => {
    const standing = JETTY.filter(({ size }) => size[1] > 300)
    expect(standing).toHaveLength(1)
    for (const [matrices, blocks] of [[jetties, standing], [roofs, ROOF]] as const) {
      for (const matrix of matrices) {
        for (const { pos, size } of blocks) {
          const foot = new THREE.Vector3(pos[0], pos[1] - size[1] / 2, pos[2]).applyMatrix4(matrix)
          expect(foot.y).toBeLessThan(groundFn(foot.x, foot.z))
          expect(offSinkhole(foot)).toBe(true)
        }
      }
    }
  })
})

describe('the Giant Scorpion bringing towers down', () => {
  const eye = { x: 0, z: 0 }
  const boss = { x: 800, z: 0 }

  it('takes the ones beside it and the ones in front of it, not those behind it or off to the side', () => {
    expect(broughtDown({ x: 900, z: 100 }, eye, boss)).toBe(true)
    expect(broughtDown({ x: 600, z: 200 }, eye, boss)).toBe(true)
    expect(broughtDown({ x: 1200, z: 0 }, eye, boss)).toBe(false)
    expect(broughtDown({ x: 200, z: 200 }, eye, boss)).toBe(false)
    expect(broughtDown({ x: -100, z: 0 }, eye, boss)).toBe(false)
  })

  it('takes the houses its claws reach, not the low ones in front of it', () => {
    expect(ploughedThrough({ x: 900, z: 100 }, boss)).toBe(true)
    expect(ploughedThrough({ x: 400, z: 0 }, boss)).toBe(false)
  })

  it('takes none while there is no scorpion', () => {
    for (const t of city) {
      expect(broughtDown(t, eye, PLOUGHING)).toBe(false)
      expect(ploughedThrough(t, PLOUGHING)).toBe(false)
    }
  })
})
