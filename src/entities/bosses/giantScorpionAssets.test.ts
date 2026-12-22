import { describe, expect, it } from 'vitest'
import type * as THREE from 'three'
import { SCORPION_FEMUR_GEO, SCORPION_TIBIA_GEO } from './giantScorpionAssets'

/** The x half-width and the middle z of `geo`'s vertices between two heights. */
function slice(geo: THREE.BufferGeometry, from: number, to: number) {
  const p = geo.attributes.position
  let half = 0
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < from || p.getY(i) > to) continue
    half = Math.max(half, Math.abs(p.getX(i)))
    lo = Math.min(lo, p.getZ(i))
    hi = Math.max(hi, p.getZ(i))
  }
  return { half, z: (lo + hi) / 2 }
}

describe('the Giant Scorpion’s legs (#2265)', () => {
  it('are waisted at each joint, plates swelling either side', () => {
    for (const [geo, at, w] of [[SCORPION_FEMUR_GEO, 0.5, 0.021], [SCORPION_TIBIA_GEO, 0.6, 0.031]] as const) {
      const joint = slice(geo, at - w, at + w).half
      expect(slice(geo, at - 0.4, at - 0.1).half).toBeGreaterThan(joint * 1.4)
      expect(slice(geo, at + 0.045, 1).half).toBeGreaterThan(joint * 1.4)
    }
  })

  it('bend at the ankle and end in a point where `setLimb` lays the foot', () => {
    expect(slice(SCORPION_TIBIA_GEO, 0.62, 0.64).z).toBeGreaterThan(2)
    const tip = slice(SCORPION_TIBIA_GEO, 0.999, 1)
    expect(tip.half).toBeCloseTo(0)
    expect(tip.z).toBeCloseTo(0)
  })
})
