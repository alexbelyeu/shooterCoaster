import { describe, expect, it } from 'vitest'
import { lapStart, ROW, TARGET_PX, targetAt } from './shootingRow'

const WIDTH = 307
const centre = (i: number, laps = 0) => ((lapStart(i) + laps) % 1) * (WIDTH + TARGET_PX) - TARGET_PX / 2

describe('the loading screen row', () => {
  it('stands every target whole on the narrowest rail before it moves', () => {
    for (let i = 0; i < ROW.length; i++) {
      expect(centre(i)).toBeGreaterThanOrEqual(TARGET_PX / 2)
      expect(centre(i)).toBeLessThanOrEqual(WIDTH - TARGET_PX / 2)
    }
  })
  it('finds each target where its lap has carried it, round the end and back', () => {
    for (const laps of [0, 0.1, 0.4, 3.75]) {
      for (let i = 0; i < ROW.length; i++) expect(targetAt(centre(i, laps), laps, WIDTH)).toBe(i)
    }
  })
  it('forgives a thumb just beside a target and misses between two', () => {
    expect(targetAt(centre(1) + TARGET_PX / 2 + 8, 0, WIDTH)).toBe(1)
    expect(targetAt((centre(1) + centre(2)) / 2, 0, WIDTH)).toBe(-1)
  })
})
