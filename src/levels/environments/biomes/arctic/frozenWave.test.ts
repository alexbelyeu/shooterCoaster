import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildArcTable } from '@/track/arcLength'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { createWaveMaterial, frozenWave } from './frozenWave'

const { track } = shippedLevel('level4')
const curve = createTrackCurve(track)
const table = buildArcTable(curve)
const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
const groundFn = drawnTerrain('arctic', createHeightFunction('arctic', trackSamples), trackSamples).surface
const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)
const { eyeHeight } = getTrackDimensions(track)
const wave = new THREE.Mesh(frozenWave(groundFn), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
const at = wave.geometry.attributes.position
const box = new THREE.Box3().setFromBufferAttribute(at as THREE.BufferAttribute)

function eyeAt(s: number): THREE.Vector3 {
  const eye = curve.getPointAt(tAtLoopDistance(table, profile[Math.round(s * 10)])).clone()
  eye.y += eyeHeight
  return eye
}

/** How near the wave comes to `p`. */
function nearest(p: THREE.Vector3): number {
  if (box.distanceToPoint(p) > 100) return Infinity
  const triangle = new THREE.Triangle()
  const near = new THREE.Vector3()
  let best = Infinity
  for (let i = 0; i < at.count; i += 3) best = Math.min(best, triangle.setFromAttributeAndIndices(at, i, i + 1, i + 2).closestPointToPoint(p, near).distanceTo(p))
  return best
}

const hits = (s: number, x: number, y: number, z: number) => new THREE.Raycaster(eyeAt(s), new THREE.Vector3(x, y, z)).intersectObject(wave).length > 0

describe('the frozen wave over the climb (level4, #2568)', () => {
  it('clears the rider over the whole run', () => {
    for (let s = 0; s < RUN_SECONDS; s += 0.1) expect(nearest(eyeAt(s))).toBeGreaterThan(2 * eyeHeight)
  })

  it('has its lip over the car from 5 to 7 s, its wall on the right and the sky on the left', () => {
    for (let s = 5; s <= 7; s += 0.5) {
      expect(hits(s, 0, 1, 0), `over ${s} s`).toBe(true)
      expect(hits(s, 0, 0, 1), `right ${s} s`).toBe(true)
      expect(hits(s, 0, 0, -1), `left ${s} s`).toBe(false)
    }
  })

  it('is open to the sky by the top of the lift', () => {
    for (const s of [3, 9, 10]) expect(hits(s, 0, 1, 0), `${s} s`).toBe(false)
  })

  it('stands on the ground, no foot in the air', () => {
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
      if (z === box.max.z) expect(y).toBeLessThanOrEqual(groundFn(x, z) + 0.01)
    }
  })

  it('stops glowing like day on a Night Ride (#1203)', () => {
    const glow = (lampGlow?: number) => (createWaveMaterial({ lampGlow }) as THREE.MeshPhongMaterial).emissiveIntensity
    expect(glow()).toBe(1)
    expect(glow(1)).toBeLessThan(0.3)
  })
})
