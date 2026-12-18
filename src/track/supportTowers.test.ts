import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from './curves/createTrackCurve'
import { buildArcTable } from './arcLength'
import { getTrackDimensions } from './trackDimensions'
import { buildTowerGeometry, buildTowersGeometry, getTowerDims, planTowers, towerWaterline } from './supportTowers'

describe('buildTowersGeometry', () => {
  const track = shippedLevel('level1').track
  const curve = createTrackCurve(track)
  const dims = getTrackDimensions(track)
  const plan = planTowers(curve, buildArcTable(curve), dims, () => 0)
  const td = getTowerDims(dims)

  it('merges every tower into one geometry, each its bucket geometry turned by its yaw and moved to its top (#806)', () => {
    expect(plan.towers.length).toBeGreaterThan(1)
    const merged = buildTowersGeometry(td, plan)!
    const buckets = plan.bucketHeights.map((h) => buildTowerGeometry(td, h))
    const counts = plan.towers.map((t) => buckets[t.bucket].attributes.position.count)
    expect(merged.attributes.position.count).toBe(counts.reduce((a, b) => a + b, 0))

    // The last tower's vertices sit where its InstancedMesh matrix used to put them; its aThick turns with it.
    const t = plan.towers[plan.towers.length - 1]
    const own = buckets[t.bucket]
    const start = merged.attributes.position.count - own.attributes.position.count
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(t.x, t.topY, t.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw),
      new THREE.Vector3(1, 1, 1),
    )
    const v = new THREE.Vector3()
    const d = new THREE.Vector3()
    let worst = 0
    for (let i = 0; i < own.attributes.position.count; i++) {
      v.fromBufferAttribute(own.attributes.position, i).applyMatrix4(m)
      worst = Math.max(worst, v.distanceTo(d.fromBufferAttribute(merged.attributes.position, start + i)))
      const thick = own.attributes.aThick
      v.set(thick.getX(i), thick.getY(i), thick.getZ(i)).transformDirection(m).multiplyScalar(Math.hypot(thick.getX(i), thick.getY(i), thick.getZ(i)))
      const mt = merged.attributes.aThick
      worst = Math.max(worst, v.distanceTo(d.set(mt.getX(start + i), mt.getY(start + i), mt.getZ(start + i))))
    }
    expect(worst).toBeLessThan(1e-3)
  })

  it('is null for a track with no towers', () => {
    expect(buildTowersGeometry(td, { ...plan, towers: [] })).toBeNull()
  })
})

describe('planTowers', () => {
  it("skips a tower whose legs would run through the ground on their way down, over a floating island's edge (#1172)", () => {
    const track = shippedLevel('level1').track
    const curve = createTrackCurve(track)
    const table = buildArcTable(curve)
    const dims = getTrackDimensions(track)
    const deep = planTowers(curve, table, dims, () => -300)
    const t = deep.towers[Math.floor(deep.towers.length / 2)]
    const reach = Math.hypot(t.feet[0].x - t.x, t.feet[0].z - t.z)
    // A ring of ground high under the legs' middles, low at the tower's centre and its feet
    const ring = (x: number, z: number) => {
      const r = Math.hypot(x - t.x, z - t.z)
      return r > reach * 0.3 && r < reach * 0.6 ? t.topY - 20 : -300
    }
    const at = (p: { x: number; z: number }) => `${p.x.toFixed(1)},${p.z.toFixed(1)}`
    expect(deep.towers.map(at)).toContain(at(t))
    expect(planTowers(curve, table, dims, ring).towers.map(at)).not.toContain(at(t))
  })
})

describe('towerWaterline', () => {
  const track = shippedLevel('level3').track
  const curve = createTrackCurve(track)
  const dims = getTrackDimensions(track)
  const ground = (x: number) => -20 + x * 0.001
  const plan = planTowers(curve, buildArcTable(curve), dims, ground)
  const td = getTowerDims(dims)

  it('puts each leg standing in the water on its line from the top corner to its foot, at the surface (#1748)', () => {
    const legs = towerWaterline(td, plan, 0)
    const above = plan.towers.filter((t) => t.topY > 0)
    expect(above.length).toBeGreaterThan(1)
    expect(legs.length).toBe(above.length * 4)
    above.forEach((t, i) => {
      t.feet.forEach((f, j) => {
        const leg = legs[i * 4 + j]
        // Collinear with the tower's centre and the foot, between them, at the share of the way down the surface is.
        const along = Math.hypot(leg.x - t.x, leg.z - t.z) / Math.hypot(f.x - t.x, f.z - t.z)
        expect(along).toBeGreaterThan(0)
        expect(along).toBeLessThan(1)
        expect(Math.abs((leg.x - t.x) * (f.z - t.z) - (leg.z - t.z) * (f.x - t.x))).toBeLessThan(1e-6 * (1 + t.topY ** 2))
        expect(leg.half).toBeGreaterThan(td.legHalf)
      })
    })
  })

  it('leaves out legs whose foot is above the water', () => {
    expect(towerWaterline(td, plan, -100)).toEqual([])
  })
})
