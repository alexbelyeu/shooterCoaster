import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createSeaStackGeometry } from './seaProps'
import { LIFT_STACKS } from './seaPlacement'
import { createWreckGeometry, WRECK } from './wreck'

const track = shippedLevel('level3').track
const { eyeHeight } = getTrackDimensions(track)
const table = buildArcTable(createTrackCurve(track))
const eyes = Array.from({ length: table.count }, (_, i) => new THREE.Vector3(table.x[i], table.y[i] + eyeHeight, table.z[i]))

/** The nearest a rider's eye on the whole ride comes to `geometry`'s faces. */
function nearestEye(geometry: THREE.BufferGeometry): { distance: number; eye: THREE.Vector3 } {
  geometry.computeBoundingBox()
  const near = eyes.filter((e) => geometry.boundingBox!.distanceToPoint(e) < 60)
  const pos = geometry.getAttribute('position')
  const triangle = new THREE.Triangle()
  const at = new THREE.Vector3()
  const best = { distance: Infinity, eye: new THREE.Vector3() }
  for (let i = 0; i < pos.count; i += 3) {
    triangle.setFromAttributeAndIndices(pos, i, i + 1, i + 2)
    for (const eye of near) {
      const distance = triangle.closestPointToPoint(eye, at).distanceTo(eye)
      if (distance < best.distance) Object.assign(best, { distance, eye })
    }
  }
  return best
}

describe("level 3's first lift (#2413)", () => {
  it('climbs through the wreck, a near miss off her', () => {
    const wreck = createWreckGeometry().applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...WRECK.rotation)).setPosition(...WRECK.position),
    )
    const { distance, eye } = nearestEye(wreck)
    expect(distance).toBeGreaterThan(2 * eyeHeight)
    expect(distance).toBeLessThan(4 * eyeHeight)
    expect(eye.x).toBeLessThan(200)
    // Her stern is in the sea.
    expect(wreck.boundingBox!.min.y).toBeLessThan(0)
  })

  it.each(LIFT_STACKS.map((s, i) => [i, s] as const))('and past sea stack %i, clear of its rock', (_i, s) => {
    const rock = createSeaStackGeometry()
      .applyMatrix4(new THREE.Matrix4().makeRotationY(s.yaw).scale(new THREE.Vector3().setScalar(s.scale)).setPosition(s.x, s.y, s.z))
    const { distance } = nearestEye(rock)
    expect(distance).toBeGreaterThan(3 * eyeHeight)
    expect(distance).toBeLessThan(9 * eyeHeight)
  })
})
