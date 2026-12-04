import { describe, expect, it } from 'vitest'
import { FLASH_FREEZE, createStatue, shatter, standing, statueDrop } from './flashFreeze'

describe('Flash Freeze (#1381)', () => {
  it('a shatter breaks only its statue, once, for the bonus', () => {
    const a = createStatue({ x: 0, y: 0, z: -40 }, 4, 'drop')
    const b = createStatue({ x: 0, y: 0, z: -70 }, 4, 'drop')
    expect(shatter(a)).toBe(FLASH_FREEZE.shatterBonus)
    expect(shatter(a)).toBe(0)
    expect(standing(a)).toBe(false)
    expect(standing(b)).toBe(true)
  })

  it('a fallen statue blocks nothing', () => {
    const s = createStatue({ x: 0, y: 0, z: -50 }, 4, 'sink')
    s.age = FLASH_FREEZE.seconds
    expect(standing(s)).toBe(false)
    expect(shatter(s)).toBe(0)
  })

  it('a flier hangs, then drops faster and faster; a ground enemy stands, then sinks its depth', () => {
    expect(statueDrop(FLASH_FREEZE.airHold, 'drop')).toBe(0)
    const early = statueDrop(0.6, 'drop')
    expect(early).toBeGreaterThan(0)
    expect(statueDrop(1.0, 'drop') - early).toBeGreaterThan(early)
    expect(statueDrop(FLASH_FREEZE.groundHold, 'sink')).toBe(0)
    expect(statueDrop(FLASH_FREEZE.seconds, 'sink')).toBeCloseTo(FLASH_FREEZE.sinkDepth)
  })
})
