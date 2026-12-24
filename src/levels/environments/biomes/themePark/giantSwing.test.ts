import { Box3, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { buildSwingBase, buildSwingTop } from '../../SwingRide'
import { RIDES } from './parkSpec'

const { track } = shippedLevel('level1')
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const eye = getTrackDimensions(track).eyeHeight
const groundFn = createTerrainSurface(
  createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t))),
  getTerrainMeshSize('themePark'),
)
const swing = RIDES.find((r) => r.kind === 'swingRide' && r.scale)!
const scale = swing.scale!
const ground = groundFn(swing.x, swing.z)

/** The spinning top's reach and lowest point at each radius it sweeps, as drawn. */
const top = buildSwingTop().getAttribute('position')
const swept = Array.from({ length: top.count }, (_, i) => {
  const v = new Vector3().fromBufferAttribute(top, i).multiplyScalar(scale)
  return { r: Math.hypot(v.x, v.z), y: v.y + ground }
})
const deck = new Box3().setFromBufferAttribute(buildSwingBase().getAttribute('position') as never)

/** Seconds the car spends under it, and the closest its eye comes to the chairs' sweep. */
const profile = rideProfile(table, rideModel(track, table), 60)
const under: number[] = []
let nearest = Infinity
let mast = Infinity
for (let s = 20; s < 34; s += 0.05) {
  const p = curve.getPointAt(riddenAt(profile, s) / table.length)
  const d = Math.hypot(p.x - swing.x, p.z - swing.z)
  mast = Math.min(mast, d)
  if (d < Math.max(...swept.map((v) => v.r))) under.push(s)
  for (const v of swept) nearest = Math.min(nearest, Math.hypot(v.r - d, v.y - (p.y + eye)))
}

describe('the giant swing over the rails (#2466)', () => {
  it('carries the car in under its chairs between 21 and 32 s', () => {
    expect(under[0]).toBeGreaterThan(21)
    expect(under[under.length - 1]).toBeLessThan(32)
    expect(under.length * 0.05).toBeGreaterThan(1)
  })

  it('swings its chairs past the rider as a near miss, clear of the car', () => {
    expect(nearest).toBeGreaterThan(eye + 4)
    expect(nearest).toBeLessThan(4 * eye)
  })

  it('stands its mast and deck clear of the rails', () => {
    // The mast is 2 units thick at its foot; the deck lies under the rails.
    expect(mast).toBeGreaterThan(2 * scale + 20)
    expect(ground + 1.6 * scale).toBeLessThan(65 - 20)
    expect(deck.max.x * scale).toBeLessThanOrEqual(swing.radius + 0.1)
  })
})
