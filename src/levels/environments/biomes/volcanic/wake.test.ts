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
import { yawScaleMatrix } from '../../shared/yawScaleMatrix'
import { VOLCANO_SITE } from '../../volcanoGeometry'
import { fangs, shardGroup, wakeFront } from './wake'

const { track } = shippedLevel('level5')
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const groundFn = createTerrainSurface(createHeightFunction('volcanic', sampleTrackPath((t) => curve.getPointAt(t))), getTerrainMeshSize('volcanic'))
const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)
const railsAt = (second: number) => curve.getPointAt(tAtLoopDistance(table, profile[Math.round(second * 10)]))
const { eyeHeight } = getTrackDimensions(track)

/** How near the rider's eye comes to a placed shard group over the whole run. */
function nearest(fang: ReturnType<typeof fangs>[number]): number {
  const at = shardGroup().applyMatrix4(yawScaleMatrix(fang, fang.yaw, fang.scale)).attributes.position
  const triangle = new THREE.Triangle()
  const near = new THREE.Vector3()
  let best = Infinity
  for (let d = 0; d < profile[profile.length - 1]; d += 8) {
    const eye = curve.getPointAt(tAtLoopDistance(table, d)).clone()
    eye.y += eyeHeight
    if (Math.abs(eye.x - fang.x) > 200 || Math.abs(eye.z - fang.z) > 300) continue
    for (let i = 0; i < at.count; i += 3) {
      triangle.setFromAttributeAndIndices(at, i, i + 1, i + 2).closestPointToPoint(eye, near)
      best = Math.min(best, near.distanceTo(eye))
    }
  }
  return best
}

describe('the slope wakes (level5, #2420)', () => {
  it('has a fang of rock pass within a near miss of the car all the way up the climb, clear of it', () => {
    const gaps = fangs(groundFn).map(nearest)
    for (const gap of gaps) {
      expect(gap).toBeGreaterThan(1.5 * eyeHeight)
      expect(gap).toBeLessThan(4 * eyeHeight)
    }
  })

  it('sends the crack ahead of the car from the tube to the hole in the flank', () => {
    for (let s = 2; s <= 14; s++) expect(wakeFront(s)).toBeGreaterThan(railsAt(s).x - VOLCANO_SITE.x)
    expect(wakeFront(0)).toBeLessThan(railsAt(0).x - VOLCANO_SITE.x)
  })
})
