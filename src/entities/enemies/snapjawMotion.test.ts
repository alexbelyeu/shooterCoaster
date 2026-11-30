import { describe, expect, it } from 'vitest'
import { SNAPJAW, newSnapjawPose, snapjawPose } from './snapjawMotion.hot'

describe('snapjawPose', () => {
  it('rears up from the undergrowth and stays up', () => {
    const p = newSnapjawPose()
    expect(snapjawPose(0, 0, p).rise).toBeCloseTo(0)
    let lowest = 1
    for (let t = SNAPJAW.riseS; t < 10; t += 0.1) lowest = Math.min(lowest, snapjawPose(t, 0, p).rise)
    expect(lowest).toBe(1)
  })

  it('snaps shut once a cycle and stands open most of it', () => {
    const p = newSnapjawPose()
    let shut = 0
    let open = 0
    const n = 360
    for (let i = 0; i < n; i++) {
      snapjawPose(SNAPJAW.riseS + (i / n) * SNAPJAW.cycle * 2, 0.3, p)
      if (p.jaw < 0.05) shut++
      if (p.jaw > SNAPJAW.open * 0.99) open++
    }
    expect(shut).toBeGreaterThan(0)
    expect(open / n).toBeGreaterThan(0.7)
  })

  it('sways within its lean', () => {
    const p = newSnapjawPose()
    let most = 0
    for (let t = 0; t < 5; t += 0.05) most = Math.max(most, Math.abs(snapjawPose(t, 1, p).sway))
    expect(most).toBeLessThanOrEqual(SNAPJAW.sway + 1e-9)
    expect(most).toBeGreaterThan(SNAPJAW.sway * 0.9)
  })
})
