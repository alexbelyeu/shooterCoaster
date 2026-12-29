import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildTrackIndex, trackFrameAt } from '@/levels/environments/shared/trackClearance'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { bloomSpan, inClearing } from './bloom'
import { RIDE_EYE } from './config'
import { champion } from './champion'
import { GROVE, grove, VINE_EYE_CLEARANCE } from './jungleLayout'
import { giantGeometry } from './jungleProps'

const level = shippedLevel('level8')
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const groundFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
const speeds = rideModel(level.track, table)
const profile = rideProfile(table, speeds, 45)
const giants = grove(table, groundFn)
const index = buildTrackIndex(table)
const { position } = giantGeometry().attributes
const points = giants.flatMap((p) => {
  const matrix = yawScaleMatrix(p, p.yaw, p.scale)
  return Array.from({ length: position.count }, (_, v) => new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(matrix))
})

describe('the grove at the foot of the helix (#3010)', () => {
  it('is ridden through as the frog leaves', () => {
    expect(GROVE.from).toBeGreaterThan(riddenAt(profile, champion.from + champion.seconds - 0.1))
    expect(GROVE.to).toBeLessThan(riddenAt(profile, 35.5))
  })

  it('stands its trunks off every stretch of rails, their crowns over the rider or under the rails', () => {
    for (const p of giants) expect(index.near(p.x, p.z, 20)).toBe(false)
    for (const p of points) {
      const blocked = index.near(p.x, p.z, 14, (i) => p.y > table.y[i] - 4 && p.y < table.y[i] + RIDE_EYE + VINE_EYE_CLEARANCE)
      expect(blocked).toBe(false)
    }
  })

  it("leaves the Guardian's clearing open", () => {
    const sight = trackFrameAt(table, bloomSpan(table, speeds).to)
    for (const p of points) expect(inClearing(sight, p)).toBe(false)
  })
})
