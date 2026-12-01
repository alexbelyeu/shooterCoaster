import { describe, expect, it } from 'vitest'
import { TEMPLE, templeToWorld, templeTurn, worldToTemple } from './config'

describe('the temple model frame', () => {
  it('round-trips a point world → model → world and model → world → model', () => {
    let worst = 0
    for (let i = 0; i < 64; i++) {
      const x = Math.sin(i * 1.7) * 2000
      const z = Math.cos(i * 2.3) * 2000
      const m = worldToTemple(x, z)
      const w = templeToWorld(m.x, m.z)
      const p = templeToWorld(x, z)
      const back = worldToTemple(p.x, p.z)
      worst = Math.max(worst, Math.hypot(w.x - x, w.z - z), Math.hypot(back.x - x, back.z - z))
    }
    expect(worst).toBeLessThan(1e-9)
  })

  it('stands the model at the temple, its stair (+z) facing the origin', () => {
    expect(templeToWorld(0, 0)).toEqual({ x: TEMPLE.x, z: TEMPLE.z })
    const stair = templeTurn(0, 1)
    const toOrigin = Math.hypot(TEMPLE.x, TEMPLE.z)
    expect(stair.x).toBeCloseTo(-TEMPLE.x / toOrigin, 9)
    expect(stair.z).toBeCloseTo(-TEMPLE.z / toOrigin, 9)
  })
})
