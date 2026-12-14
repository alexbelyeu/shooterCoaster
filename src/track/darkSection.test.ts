import { describe, expect, it } from 'vitest'
import { DARK_GATE, darkSectionAt, darkSectionDepth } from './darkSection.hot'
import type { DarkSectionSpec } from '@/types/level'

const cave = { from: 0.3, to: 0.4, ramp: 0.02, flashReach: 100 }

describe('darkSectionDepth', () => {
  it('is 0 without sections and outside them', () => {
    expect(darkSectionDepth(undefined, 0.35)).toBe(0)
    expect(darkSectionDepth([], 0.35)).toBe(0)
    expect(darkSectionDepth([cave], 0.29)).toBe(0)
    expect(darkSectionDepth([cave], 0.41)).toBe(0)
  })

  it('eases in over the ramp, holds fully dark, eases out before the end', () => {
    expect(darkSectionDepth([cave], 0.3)).toBe(0)
    expect(darkSectionDepth([cave], 0.31)).toBeCloseTo(0.5, 6)
    expect(darkSectionDepth([cave], 0.32)).toBe(1)
    expect(darkSectionDepth([cave], 0.35)).toBe(1)
    expect(darkSectionDepth([cave], 0.39)).toBeCloseTo(0.5, 6)
    expect(darkSectionDepth([cave], 0.4)).toBe(0)
  })

  it('rises monotonically through the ramp', () => {
    const depths = Array.from({ length: 21 }, (_, i) => darkSectionDepth([cave], 0.3 + (i / 20) * cave.ramp))
    expect(depths.every((d, i) => i === 0 || d >= depths[i - 1])).toBe(true)
  })

  it('finds the section the ride is in among several', () => {
    const later = { from: 0.7, to: 0.8, ramp: 0.01, flashReach: 100 }
    expect(darkSectionDepth([cave, later], 0.75)).toBe(1)
    expect(darkSectionDepth([cave, later], 0.5)).toBe(0)
    expect(darkSectionAt([cave, later], 0.75)).toBe(later)
    expect(darkSectionAt([cave, later], 0.5)).toBeUndefined()
  })
})

describe('a gated dark section (#1419)', () => {
  const throat = { ...cave, gated: true }
  const depthAt = (t: number, gate: number, sections: readonly DarkSectionSpec[] = [throat]) => {
    DARK_GATE.value = gate
    const depth = darkSectionDepth(sections, t)
    DARK_GATE.value = 0
    return depth
  }
  it('is as dark as its gate, and an ungated one ignores the gate', () => {
    expect(depthAt(0.35, 0)).toBe(0)
    expect(depthAt(0.35, 0.5)).toBe(0.5)
    expect(depthAt(0.35, 1)).toBe(1)
    expect(depthAt(0.31, 1)).toBeCloseTo(0.5, 6)
    expect(depthAt(0.35, 0, [cave])).toBe(1)
  })
})
