import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { GUARDIAN_BODY } from '@/entities/bosses/bossBodies'
import { GUARDIAN_SCALE } from '@/entities/bosses/guardianMotion.hot'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { GUARDIAN_SITE, RIDE_EYE } from './config'
import { eyeAt, type Vec3 } from './jungleLayout'
import { shrubGeometry, vinesGeometry } from './jungleProps'
import { FIG, stranglerFig } from './stranglerFig'

const curve = createTrackCurve(shippedLevel('level8').track)
const track = buildArcTable(curve)
const groundFn = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))
const eyes = Array.from({ length: Math.ceil(track.count / 4) }, (_, k) => ({ s: track.s[k * 4], at: new THREE.Vector3().copy(eyeAt(track, k * 4)) }))
const fig = stranglerFig(track, groundFn)

/** The nearest the rider's eye comes to `geometry`'s faces on the whole ride, and where. */
function nearest(geometry: THREE.BufferGeometry): { distance: number; s: number } {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry
  flat.computeBoundingBox()
  const near = eyes.filter((e) => flat.boundingBox!.distanceToPoint(e.at) < 60)
  const pos = flat.getAttribute('position')
  const triangle = new THREE.Triangle()
  const at = new THREE.Vector3()
  let best = { distance: Infinity, s: 0 }
  for (let i = 0; i < pos.count; i += 3) {
    triangle.setFromAttributeAndIndices(pos, i, i + 1, i + 2)
    for (const e of near) {
      const distance = triangle.closestPointToPoint(e.at, at).distanceTo(e.at)
      if (distance < best.distance) best = { distance, s: e.s }
    }
  }
  return best
}

describe("level 8's strangler fig (#2421)", () => {
  it('passes its wood and vines a near miss off the rider, on the lift', () => {
    const { distance, s } = nearest(vinesGeometry([fig], fig.limbs))
    expect(distance).toBeGreaterThan(2 * RIDE_EYE)
    expect(distance).toBeLessThan(4 * RIDE_EYE)
    expect(s).toBeGreaterThan(600)
    expect(s).toBeLessThan(FIG.storeys[2] + 60)
  })

  it('leaves the ride a way through its leaves', () => {
    const shrub = shrubGeometry()
    for (const p of fig.leaves) {
      const { distance } = nearest(shrub.clone().applyMatrix4(yawScaleMatrix(p, p.yaw, p.scale)))
      expect(distance).toBeGreaterThan(2 * RIDE_EYE)
    }
    for (const s of FIG.storeys) expect(fig.leaves.filter((p) => Math.abs(p.y - track.y[track.s.findIndex((d) => d >= s)] - 35) < 16).length).toBeGreaterThan(8)
  })

  it("leaves the finale's rider a clear line to the Guardian's chest glyphs behind the lift", () => {
    const [across, up, out] = GUARDIAN_BODY.chestGlyph.map((v) => v * GUARDIAN_SCALE)
    const blocked: string[] = []
    for (const share of [0.815, 0.825, 0.835, 0.845]) {
      const eye = new THREE.Vector3().copy(eyeAt(track, track.s.findIndex((d) => d >= share * track.length)))
      // Its glyphs dip as it leans over the track.
      for (const side of [-1, 1]) for (const dip of [0, 40]) {
        const glyph = new THREE.Vector3(GUARDIAN_SITE.x + out, groundFn(GUARDIAN_SITE.x, GUARDIAN_SITE.z) + up - dip, GUARDIAN_SITE.z + side * across)
        const ray = new THREE.Ray(eye, glyph.sub(eye).normalize())
        const off = (a: Vec3, b: Vec3) => Math.sqrt(ray.distanceSqToSegment(new THREE.Vector3().copy(a), new THREE.Vector3().copy(b)))
        fig.limbs.forEach(([a, b, r], i) => { if (off(a, b) < r) blocked.push(`${share} ${side} limb ${i}`) })
        fig.leaves.forEach((p, i) => { if (off({ ...p, y: p.y + p.scale * 0.55 }, { ...p, y: p.y + p.scale * 0.55 }) < p.scale) blocked.push(`${share} ${side} leaves ${i}`) })
        for (const p of fig.giants) {
          const crown = { ...p, y: p.y + p.scale * 0.85 }
          if (off(p, crown) < p.scale * 0.05 || off(crown, crown) < p.scale * 0.35) blocked.push(`${share} ${side} giant`)
        }
      }
    }
    expect(blocked).toEqual([])
  })
})
