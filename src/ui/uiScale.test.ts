import { readFileSync } from 'fs'
import { describe, expect, it } from 'vitest'
import { uiScale } from './uiScale'

describe('uiScale', () => {
  it('leaves every window under 1600x900 at the design size', () => {
    for (const [w, h] of [[1440, 790], [1366, 1024], [2560, 899], [1599, 2560], [844, 390]]) expect(uiScale(w, h)).toBe(1)
  })

  it('grows with the tighter side to a cap of 2', () => {
    expect(uiScale(1920, 1080)).toBeCloseTo(1.2)
    expect(uiScale(2560, 1440)).toBeCloseTo(1.6)
    expect(uiScale(3440, 1440)).toBeCloseTo(1.6)
    expect(uiScale(1920, 1440)).toBeCloseTo(1.2)
    expect(uiScale(3840, 2160)).toBe(2)
  })

  it('is the sum the page is scaled by', () => {
    const html = readFileSync('index.html', 'utf8')
    expect(html).toContain('--u: clamp(1PX, min(100vw / 1600, 100vh / 900), 2PX);')
    expect(html).toContain('font-size: clamp(100%, min(1vw, 100vh / 56.25), 200%);')
  })
})
