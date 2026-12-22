import { describe, expect, it } from 'vitest'
import { ARCH_PILLAR_BASE_RADIUS, ARCH_PILLAR_HEIGHT, ARCH_RADIUS } from '../../landmarkDimensions'
import { buildArchRock } from './archRock'

describe('buildArchRock', () => {
  const geo = buildArchRock()
  const p = geo.attributes.position
  const col = geo.attributes.color

  it('keeps each pillar inside the footprint archFeet and its shadow assume', () => {
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      // The fallen blocks lie low between the pillars; the span starts at the pillar tops
      if (y > ARCH_PILLAR_HEIGHT || Math.abs(Math.abs(x) - ARCH_RADIUS) > ARCH_PILLAR_BASE_RADIUS + 1) continue
      expect(Math.hypot(Math.abs(x) - ARCH_RADIUS, p.getZ(i))).toBeLessThanOrEqual(ARCH_PILLAR_BASE_RADIUS + 1e-3)
    }
    let minY = Infinity
    for (let i = 0; i < p.count; i++) minY = Math.min(minY, p.getY(i))
    expect(minY).toBeLessThan(0)
  })

  it('paints the pillars in sandstone bands, not one tone', () => {
    const tones = new Set<string>()
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > ARCH_PILLAR_HEIGHT || Math.abs(Math.abs(p.getX(i)) - ARCH_RADIUS) > ARCH_PILLAR_BASE_RADIUS) continue
      tones.add(col.getX(i).toFixed(2))
    }
    expect(tones.size).toBeGreaterThan(8)
  })

  it('keeps its triangles cheap enough for four instances', () => {
    expect(geo.index!.count / 3).toBeLessThan(1200)
  })
})
