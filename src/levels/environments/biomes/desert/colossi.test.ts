import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { COLOSSI, KING } from './colossi'
import { PYRAMID_BASE_Y } from './desertTrack'
import { PYRAMID } from './landmarks'
import { buildPyramidStone } from './pyramidStone'

const { track } = shippedLevel('level2')
const curve = createTrackCurve(track)
const { eyeHeight } = getTrackDimensions(track)
const rails = Array.from({ length: 3000 }, (_, i) => curve.getPointAt(i / 3000).clone())
const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
const groundFn = drawnTerrain('desert', createHeightFunction('desert', trackSamples), trackSamples).surface
const site = new THREE.Matrix4().makeRotationY(PYRAMID.yaw).setPosition(PYRAMID.x, PYRAMID_BASE_Y, PYRAMID.z)
const kings = COLOSSI.map((m) => buildPyramidStone(KING, 48).applyMatrix4(m).applyMatrix4(site))

/** How near the rider's eye comes to a king over the whole ride. */
function nearest(king: THREE.BufferGeometry): number {
  const at = king.attributes.position
  const triangle = new THREE.Triangle()
  const near = new THREE.Vector3()
  const box = king.boundingBox ?? new THREE.Box3().setFromBufferAttribute(at as THREE.BufferAttribute)
  let best = Infinity
  for (const p of rails) {
    const eye = p.clone().setY(p.y + eyeHeight)
    if (box.distanceToPoint(eye) > 150) continue
    for (let i = 0; i < at.count; i += 3) {
      triangle.setFromAttributeAndIndices(at, i, i + 1, i + 2).closestPointToPoint(eye, near)
      best = Math.min(best, near.distanceTo(eye))
    }
  }
  return best
}

describe('the avenue of colossi (level 2, #2415)', () => {
  const gaps = kings.map(nearest)

  it('stands clear of the car all along the ride', () => {
    for (const gap of gaps) expect(gap).toBeGreaterThan(1.5 * eyeHeight)
  })

  it('has the bowed king and the last one pass within a near miss of the climbing car', () => {
    for (const gap of gaps.slice(2)) expect(gap).toBeLessThan(4 * eyeHeight)
  })

  it('stands each in the sand, its feet out of sight', () => {
    for (const m of COLOSSI) {
      for (const { pos: [x, y, z], size } of KING.slice(0, 2)) {
        const foot = new THREE.Vector3(x, y - size[1] / 2, z).applyMatrix4(m).applyMatrix4(site)
        expect(foot.y).toBeLessThan(groundFn(foot.x, foot.z))
      }
    }
  })
})
