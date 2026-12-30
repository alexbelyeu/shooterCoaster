import { describe, expect, it } from 'vitest'
import { keelGeometry, KEEL_REACH } from './islandKeel'

const TOP = 0.05
const DEPTH = 0.93

/** The keel's outline seen side on: its widest reach in 12 slices down its depth. */
function silhouette(seed: number): number[] {
  const g = keelGeometry(seed, TOP, DEPTH)
  const p = g.attributes.position
  const out = new Array(12).fill(0)
  for (let i = 0; i < p.count; i++) {
    const s = Math.min(11, Math.floor(((-TOP - p.getY(i)) / (DEPTH * 1.12)) * 12))
    out[s] = Math.max(out[s], Math.abs(p.getX(i)))
  }
  g.dispose()
  return out
}

describe('keelGeometry (#2078)', () => {
  it('hangs under its top and inside the waterfalls\' edge', () => {
    let high = -Infinity
    let low = Infinity
    let reach = 0
    for (let seed = 0; seed < 40; seed++) {
      const g = keelGeometry(seed, TOP, DEPTH)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        high = Math.max(high, p.getY(i))
        low = Math.min(low, p.getY(i))
        reach = Math.max(reach, Math.hypot(p.getX(i), p.getZ(i)))
      }
      g.dispose()
    }
    expect(high).toBeLessThanOrEqual(-TOP + 1e-3)
    expect(low).toBeGreaterThan(-TOP - DEPTH * 1.3)
    expect(reach).toBeLessThanOrEqual(KEEL_REACH + 1e-6)
  })

  it('faces out, so its rock is drawn from outside', () => {
    const g = keelGeometry(3, TOP, DEPTH)
    const p = g.attributes.position
    const n = g.attributes.normal
    let out = 0
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3
      const z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
      if (x * n.getX(i) + z * n.getZ(i) - n.getY(i) * 0.1 > 0) out++
    }
    expect(out / (p.count / 3)).toBeGreaterThan(0.9)
    g.dispose()
  })

  it('shows whoever looks up at it ledges all the way down, in two tones or more (#3173)', () => {
    for (let seed = 0; seed < 40; seed++) {
      const g = keelGeometry(seed, TOP, DEPTH)
      const { position: p, normal: n, color: c } = g.attributes
      const depths = new Set<number>()
      const tones = new Set<string>()
      for (let i = 0; i < p.count; i += 3) {
        if (n.getY(i) > -0.85) continue
        depths.add(Math.round((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / (DEPTH * 0.1)))
        // Hue, not brightness: each stratum its own rock
        tones.add((c.getX(i) / c.getZ(i)).toFixed(1))
      }
      expect(depths.size, `seed ${seed}`).toBeGreaterThanOrEqual(3)
      expect(tones.size, `seed ${seed}`).toBeGreaterThanOrEqual(2)
      g.dispose()
    }
  })

  it('gives neighbouring islands different rock', () => {
    for (let seed = 0; seed < 20; seed++) {
      const a = silhouette(seed)
      const b = silhouette(seed + 1)
      expect(Math.max(...a.map((v, i) => Math.abs(v - b[i])))).toBeGreaterThan(0.05)
    }
  })

  it('is the same rock every load', () => {
    expect(silhouette(7)).toEqual(silhouette(7))
  })
})
