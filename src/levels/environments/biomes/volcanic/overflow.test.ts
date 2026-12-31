import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'
import { levelTrees } from '../../shared/treePlacement'
import { TREES } from './config'
import { VOLCANO_BASE_Y } from './infernoTrack'
import { dropFloorT } from './plug'
import { OVERFLOW, calderaGlow, hillGlow, overflowFloor, overflowLevel, overflowReaches, skimValleys, stormIn, treeCatches } from './overflow'
import { createOverflowFlows, createOverflowSheet } from './overflowGeometry'

const track = shippedLevel('level5').track
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const profile = rideProfile(table, rideModel(track, table), 62)
const heightFn = createHeightFunction('volcanic', sampleTrackPath((t) => curve.getPointAt(t)))
const ground = createTerrainSurface(heightFn, getTerrainMeshSize('volcanic'))
/** The level second the ride reaches track share `t`. */
const secondAt = (t: number) => profile.findIndex((d) => d / table.length >= t) / 10

/** The plain's drawn ground on a 100-unit grid out to 4000, off the volcano. */
const plain: number[] = []
for (let x = -4000; x <= 4000; x += 100) {
  for (let z = -4000; z <= 4000; z += 100) {
    if (Math.hypot(x - VOLCANO_SITE.x, z - VOLCANO_SITE.z) > VOLCANO.baseRadius) plain.push(ground(x, z))
  }
}
plain.sort((a, b) => a - b)

describe("level 5's Overflow (#1386)", () => {
  it('rises only after the plug has blown, whoever blows it: the car reaches the drop floor first', () => {
    expect(secondAt(dropFloorT(table, VOLCANO_BASE_Y))).toBeLessThan(OVERFLOW.from)
  })

  it('leaves the plain dry at the start of the rise and covers its low ground by the end', () => {
    expect(overflowLevel(OVERFLOW.from)).toBeLessThan(plain[0])
    expect(overflowLevel(OVERFLOW.to)).toBeGreaterThan(plain[Math.floor(plain.length * 0.1)])
    expect(overflowLevel(OVERFLOW.to + 20)).toBe(OVERFLOW.high)
  })

  it('never reaches the rails: everywhere on the ride they stand a car over the full lake', () => {
    const car = getTrackDimensions(track).eyeHeight
    let lowest = Infinity
    for (let i = 0; i < table.count; i++) lowest = Math.min(lowest, table.y[i])
    expect(lowest - OVERFLOW.high).toBeGreaterThanOrEqual(car)
  })

  it('stands the enemies in it, never under it', () => {
    for (const t of [10, 25, 30, 45]) {
      for (const g of [-5, 0, 20, 100]) {
        expect(overflowFloor(g, t)).toBeGreaterThanOrEqual(g)
        expect(overflowFloor(g, t)).toBeGreaterThanOrEqual(overflowLevel(t) - OVERFLOW.wade)
      }
    }
  })

  it('inverts its rise', () => {
    for (const t of [23, 28, 33, 39]) expect(overflowReaches(overflowLevel(t))).toBeCloseTo(t, 6)
    expect(overflowReaches(OVERFLOW.high + 1)).toBe(Infinity)
  })

  it('rings the camelbacks with lava by 30 s, and the car skims it in their valleys', () => {
    const valleys = skimValleys(table, ground)
    const skimmed = valleys.filter((v) => {
      const level = overflowLevel(secondAt(v.t))
      return level > ground(v.x, v.z) + 1 && v.y - level < OVERFLOW.sparkReach
    })
    expect(skimmed.length).toBeGreaterThanOrEqual(2)
    for (const v of skimmed) expect(secondAt(v.t)).toBeGreaterThan(OVERFLOW.from)
    expect(skimmed.some((v) => secondAt(v.t) <= 31)).toBe(true)
  })

  it('sets some of the plain\'s trees alight before the Titan rises', () => {
    const trees = levelTrees('volcanic', { trees: TREES }, 60, heightFn, heightFn, table)
    const lit = trees.filter((tree) => treeCatches(tree.y, 1) < OVERFLOW.to)
    expect(lit.length).toBeGreaterThan(5)
    expect(lit.length).toBeLessThan(trees.length)
  })

  it('pours its flows down the flanks clear of the rails and the holes they ride through', () => {
    const flows = createOverflowFlows()
    const pos = flows.getAttribute('position')
    let nearest = Infinity
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k) + VOLCANO_SITE.x, y = pos.getY(k) + VOLCANO_BASE_Y, z = pos.getZ(k) + VOLCANO_SITE.z
      for (let i = 0; i < table.count; i += 4) nearest = Math.min(nearest, Math.hypot(table.x[i] - x, table.y[i] - y, table.z[i] - z))
    }
    flows.dispose()
    expect(nearest).toBeGreaterThan(80)
  })

  it('draws the sheet only over the low ground', () => {
    const sheet = createOverflowSheet(ground, getTerrainMeshSize('volcanic'))
    const cells = sheet.getIndex()!.count / 6
    const side = Math.sqrt(sheet.getAttribute('position').count)
    sheet.dispose()
    expect(cells).toBeGreaterThan(100)
    expect(cells).toBeLessThan(0.5 * (side - 1) ** 2)
  })
})

describe('the caldera glow (#2098)', () => {
  it('is dark before the lava rises, rises with the lake and is whole when the Titan rises out of it', () => {
    expect(calderaGlow(0)).toBe(0)
    expect(calderaGlow(OVERFLOW.from)).toBe(0)
    expect(calderaGlow(OVERFLOW.to)).toBeCloseTo(1, 9)
    expect(calderaGlow(OVERFLOW.to + 20)).toBeCloseTo(1, 9)
    for (let t = OVERFLOW.from; t < OVERFLOW.to; t += 1) expect(calderaGlow(t + 1)).toBeGreaterThan(calderaGlow(t))
  })
})

describe("the hillsides' own light (#3206)", () => {
  it('comes up with the lake, is whole through the dark hills at 47 to 49 s and never goes out', () => {
    expect(hillGlow(OVERFLOW.from)).toBe(0)
    expect(hillGlow(36)).toBeGreaterThan(0.9)
    for (let t = 47; t <= 49; t += 0.5) expect(hillGlow(t)).toBeCloseTo(1, 9)
    expect(hillGlow(60)).toBeCloseTo(0.4, 9)
  })
})

describe('the ash storm (#2620)', () => {
  it('leaves the climb and the drop dark, and covers the sky for the lake crossing and the fight', () => {
    expect(stormIn(20)).toBe(0)
    expect(stormIn(23)).toBeGreaterThan(0)
    expect(stormIn(26)).toBe(1)
    expect(stormIn(60)).toBe(1)
  })
})
