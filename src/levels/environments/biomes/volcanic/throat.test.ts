import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { getTrackDimensions } from '@/track/trackDimensions'
import { VOLCANO_BASE_Y } from './infernoTrack'
import { INFERNO_TOWER, seamPoints } from './plug'
import { throatFalls, throatRocks } from './throat'

const { track } = shippedLevel('level5')
const { eyeHeight } = getTrackDimensions(track)
const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
const solids = [...throatRocks(VOLCANO_BASE_Y), ...throatFalls(VOLCANO_BASE_Y)].map((geo) => new THREE.Mesh(geo, material))

/** Whether a stone or a fall stands between `from` and `to`. */
function blocked(from: THREE.Vector3, to: THREE.Vector3): boolean {
  const line = to.clone().sub(from)
  return new THREE.Raycaster(from, line.clone().normalize(), 0, line.length()).intersectObjects(solids).length > 0
}

describe("the volcano's inside (level5, #2949)", () => {
  const eye = new THREE.Vector3(INFERNO_TOWER.x, VOLCANO_BASE_Y + INFERNO_TOWER.topUp + eyeHeight, INFERNO_TOWER.z)

  it("hides none of the plug's seams from the drop tower's top", () => {
    for (const { x, y, z } of seamPoints(VOLCANO_BASE_Y)) expect(blocked(eye, new THREE.Vector3(x, y, z))).toBe(false)
  })

  it('leaves the line of imps across the floor in sight', () => {
    for (let side = -300; side <= 300; side += 50) {
      expect(blocked(eye, new THREE.Vector3(eye.x + 1000, VOLCANO_BASE_Y + 40, eye.z + side)), `side ${side}`).toBe(false)
    }
  })

  it('stands clear of the rails', () => {
    const curve = createTrackCurve(track)
    const table = buildArcTable(curve)
    const at = new THREE.Vector3()
    const corner = new THREE.Vector3()
    let nearest = Infinity
    for (let i = 0; i < table.count; i++) {
      at.set(table.x[i], table.y[i], table.z[i])
      for (const { geometry } of solids) {
        const { position } = geometry.attributes
        for (let k = 0; k < position.count; k++) nearest = Math.min(nearest, corner.fromBufferAttribute(position, k).distanceTo(at))
      }
    }
    expect(nearest).toBeGreaterThan(2 * eyeHeight)
  })
})
