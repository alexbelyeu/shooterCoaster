import { describe, expect, it } from 'vitest'
import { chainAtRisk } from './chainKeeper'

describe('chainAtRisk (#2182)', () => {
  it('is due once two hits at the rate no longer fit in the window', () => {
    // 15+ links: a 1.4 s window; two hits at 3 a second take 0.67 s.
    expect(chainAtRisk(40, 0.5, 3)).toBe(false)
    expect(chainAtRisk(40, 0.8, 3)).toBe(true)
  })

  it('leaves a chain under 2× alone', () => {
    expect(chainAtRisk(3, 1.9, 3)).toBe(false)
  })
})
