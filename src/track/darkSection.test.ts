import { describe, expect, it } from 'vitest'
import { DARK_GATE, darkSectionAt, darkSectionDepth, FLASH_RISE_SECONDS, stepFlash } from './darkSection.hot'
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

describe('stepFlash, the muzzle flash in the dark (#2029)', () => {
  it('pops to full on a shot and is gone 0.11 s later without a fade', () => {
    expect(stepFlash(0, 0, 1 / 60)).toBe(1)
    expect(stepFlash(1, 0.12, 1 / 60)).toBe(0)
  })

  it('with a fade, a held trigger holds a glow that swells with each shot, never dropping to dark between them', () => {
    const dt = 1 / 60
    let level = 0
    let since = Infinity
    let low = 1
    for (let frame = 0; frame < 600; frame++) {
      if (frame % 20 === 0) since = 0 // a shot every 1/3 s
      level = stepFlash(level, since, dt, 0.8)
      since += dt
      if (frame > 60) low = Math.min(low, level)
    }
    expect(low).toBeGreaterThan(0.5)
    // The first shot eases up rather than popping: one frame in, it is a sixth of the way.
    expect(stepFlash(0, 0, dt, 0.8)).toBeCloseTo(dt / FLASH_RISE_SECONDS)
  })

  it('fades to dark over its fade once the trigger is let go', () => {
    expect(stepFlash(1, 0.5, 0.4, 0.8)).toBeCloseTo(0.5)
    expect(stepFlash(0.1, 1, 0.4, 0.8)).toBe(0)
  })
})
