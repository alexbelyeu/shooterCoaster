import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { offSinkhole } from '@/entities/bosses/scorpionSinkhole'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { buildTrackIndex } from '../../shared/trackClearance'
import { layoutCity, MINARET, MINARET_RADIUS, MINARET_TOP, PLOUGHING } from './city'
import { broughtDown } from './city.hot'
import { desertObstacles, layoutDesert } from './desertLayout'

const curve = createTrackCurve(shippedLevel('level2').track)
const track = buildArcTable(curve)
const groundFn = createTerrainSurface(createHeightFunction('desert', sampleTrackPath((t) => curve.getPointAt(t))), getTerrainMeshSize('desert'))
/** How far the widest block's corner reaches, at width 1. */
const REACH = Math.max(...MINARET.map(({ size }) => Math.hypot(size[0], size[2]) / 2))
const city = layoutCity(groundFn, track).map((matrix) => ({ matrix, x: matrix.elements[12], z: matrix.elements[14], r: REACH * new THREE.Vector3().setFromMatrixColumn(matrix, 0).length() }))

describe('the buried city (level 2, #2509)', () => {
  it("gives the intro's tour its tower's true reach and top", () => {
    expect(MINARET_RADIUS).toBeGreaterThanOrEqual(REACH)
    expect(MINARET_RADIUS - REACH).toBeLessThan(0.1)
    expect(MINARET_TOP).toBe(Math.max(...MINARET.map(({ pos, size }) => pos[1] + size[1] / 2)))
  })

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

  it('takes none while there is no scorpion', () => {
    for (const t of city) expect(broughtDown(t, eye, PLOUGHING)).toBe(false)
  })
})
