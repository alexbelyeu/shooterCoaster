import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { mergePainted } from '@/levels/environments/shared/paintedParts'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { FALLEN_GIANT, RIDE_EYE } from './config'
import { fallenGiant } from './fallenGiant'
import { VINE_EYE_CLEARANCE, eyeAt, vineGates } from './jungleLayout'
import { fallenWood, MOSS } from './jungleProps'

const level = shippedLevel('level8')
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const groundFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
const profile = rideProfile(table, rideModel(level.track, table), 45)
const giant = fallenGiant(table, groundFn)
const wood = mergePainted(fallenWood(giant))
const index = buildTrackIndex(table)

describe('the fallen giant (#3004)', () => {
  it('lies over the cut between the first two snapjaw waves', () => {
    expect(FALLEN_GIANT.from).toBeGreaterThan(riddenAt(profile, 16))
    expect(FALLEN_GIANT.to).toBeLessThan(riddenAt(profile, 18))
  })

  it("keeps its wood out of the ride's envelope on every stretch", () => {
    const { position } = wood.attributes
    const triangle = new THREE.Triangle()
    const closest = new THREE.Vector3()
    let nearest = Infinity
    for (let i = 0; i < table.count; i++) {
      const eye = new THREE.Vector3().copy(eyeAt(table, i))
      if (Math.abs(table.x[i] - giant.trunk[0][0].x) > 700 || Math.abs(table.z[i] - giant.trunk[0][0].z) > 700) continue
      for (let v = 0; v < position.count; v += 3) {
        triangle.setFromAttributeAndIndices(position, v, v + 1, v + 2)
        nearest = Math.min(nearest, triangle.closestPointToPoint(eye, closest).distanceTo(eye))
      }
    }
    expect(nearest).toBeGreaterThan(20)
  })

  it('hangs its vines and leaves clear of the rider', () => {
    const points = [
      ...giant.strands.flat().map((p) => ({ ...p, r: 0 })),
      ...giant.leaves.map((p) => ({ ...p, y: p.y + 0.55 * p.scale, r: p.scale })),
    ]
    for (const p of points) {
      const blocked = index.near(p.x, p.z, p.r + VINE_EYE_CLEARANCE, (i) => Math.abs(p.y - (table.y[i] + RIDE_EYE)) < p.r + VINE_EYE_CLEARANCE)
      expect(blocked).toBe(false)
    }
  })

  it('stands on its roots and boughs, their feet in the ground', () => {
    const feet = giant.roots.map(([, end]) => end).filter((p) => p.y < groundFn(p.x, p.z))
    expect(feet).toHaveLength(4)
  })

  it('is mossed on top and on its upright broken ends, not under its belly', () => {
    const moss = new THREE.Color(MOSS)
    const { color, normal } = wood.attributes
    const ups = Array.from({ length: color.count }, (_, v) => v).filter((v) => Math.abs(color.getX(v) - moss.r) + Math.abs(color.getY(v) - moss.g) < 1e-4).map((v) => normal.getY(v))
    expect(ups.length).toBeGreaterThan(0)
    expect(Math.min(...ups)).toBeGreaterThan(-0.2)
  })

  it('stands clear of the vine gates either side of it', () => {
    for (const p of vineGates(table, groundFn).flatMap((g) => g.giants)) {
      for (const [at, radius] of giant.trunk) expect(Math.hypot(at.x - p.x, at.z - p.z)).toBeGreaterThan(radius)
    }
  })
})
