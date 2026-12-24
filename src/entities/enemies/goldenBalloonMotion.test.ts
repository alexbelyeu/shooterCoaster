import { describe, expect, it } from 'vitest'
import { goldenBalloonRise } from './goldenBalloonMotion.hot'

const FROM = 0.4
const LIFE_S = 5

/** The heights a rider sees at each half second, drawn at `fps` with `held` more frames drawn at each clock time. */
function drawn(fps: number, held = 0): number[] {
  const seen: number[] = []
  for (let frame = 0; frame <= LIFE_S * fps; frame++) {
    let y = 0
    for (let i = 0; i <= held; i++) y = goldenBalloonRise(FROM + frame / fps, FROM)
    if (frame % (fps / 2) === 0) seen.push(y)
  }
  return seen
}

describe('the golden balloon (#2527)', () => {
  it('climbs the same path at any frame rate, however many frames hold the clock', () => {
    const at60 = drawn(60)
    for (const other of [drawn(2), drawn(30), drawn(144), drawn(2, 7)]) {
      expect(other).toHaveLength(at60.length)
      other.forEach((y, i) => expect(y).toBeCloseTo(at60[i], 6))
    }
  })

  it('starts at its spawn, climbs over its life and still bobs', () => {
    const path = drawn(60)
    expect(path[0]).toBe(0)
    expect(path[path.length - 1]).toBeGreaterThan(60)
    const steps = Array.from({ length: LIFE_S * 60 }, (_, i) => goldenBalloonRise(FROM + (i + 1) / 60, FROM) - goldenBalloonRise(FROM + i / 60, FROM))
    expect(Math.min(...steps)).toBeLessThan(-0.15)
    expect(Math.max(...steps)).toBeGreaterThan(0.75)
  })
})
