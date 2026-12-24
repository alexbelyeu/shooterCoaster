import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildArcTable } from '@/track/arcLength'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { dragon } from './dragon'

const { track } = shippedLevel('level5')
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const groundFn = createTerrainSurface(createHeightFunction('volcanic', sampleTrackPath((t) => curve.getPointAt(t))), getTerrainMeshSize('volcanic'))
const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)
const { eyeHeight } = getTrackDimensions(track)
const bones = dragon(groundFn)
const at = bones.attributes.position
const box = new THREE.Box3().setFromBufferAttribute(at as THREE.BufferAttribute)

/** How near the rider's eye comes to a bone at level second `s`. */
function nearest(s: number): number {
  const eye = curve.getPointAt(tAtLoopDistance(table, profile[Math.round(s * 10)])).clone()
  eye.y += eyeHeight
  if (box.distanceToPoint(eye) > 100) return Infinity
  const triangle = new THREE.Triangle()
  const near = new THREE.Vector3()
  let best = Infinity
  for (let i = 0; i < at.count; i += 3) {
    triangle.setFromAttributeAndIndices(at, i, i + 1, i + 2).closestPointToPoint(eye, near)
    best = Math.min(best, near.distanceTo(eye))
  }
  return best
}

describe('the dead dragon on the climb (level5, #2519)', () => {
  it('clears the rider over the whole run', () => {
    for (let s = 0; s < RUN_SECONDS; s += 0.1) expect(nearest(s)).toBeGreaterThan(1.5 * eyeHeight)
  })

  it('has bones close round the car all the way from the jaws to the end of the tail', () => {
    for (let s = 5; s <= 13; s += 0.5) expect(nearest(s)).toBeLessThan(9 * eyeHeight)
  })

  it('stands its ribs in the ground, not in the air', () => {
    let feet = 0
    for (let i = 0; i < at.count; i++) if (at.getY(i) < groundFn(at.getX(i), at.getZ(i))) feet++
    expect(feet).toBeGreaterThan(8)
  })
})
