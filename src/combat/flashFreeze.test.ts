import { describe, expect, it } from 'vitest'
import { FLASH_FREEZE, createStatue, iceInTheWay, shatter, standing, standsBetween, statueDrop } from './flashFreeze'

const eye = { x: 0, y: 0, z: 0 }
const enemy = { x: 0, y: 0, z: -100 }

describe('Flash Freeze (#1381)', () => {
  it('a statue between the eye and an enemy takes the shot', () => {
    expect(iceInTheWay(eye, enemy, [createStatue({ x: 0.5, y: 0, z: -50 }, 4, 'drop')])).toBe(0)
  })

  it('a shot past the statue, or at an enemy in front of it, reaches the enemy', () => {
    expect(iceInTheWay(eye, enemy, [createStatue({ x: 12, y: 0, z: -50 }, 4, 'drop')])).toBe(-1)
    expect(iceInTheWay(eye, { x: 0, y: 0, z: -30 }, [createStatue({ x: 0, y: 0, z: -50 }, 4, 'sink')])).toBe(-1)
    // Level with the enemy: no cover.
    expect(standsBetween(0, 0, 0, 0, 0, -100, 0, 0, -100, 16)).toBe(false)
  })

  it('the nearest of two statues in the line takes the shot', () => {
    const statues = [createStatue({ x: 0, y: 0, z: -70 }, 4, 'drop'), createStatue({ x: 0, y: 0, z: -40 }, 4, 'drop')]
    expect(iceInTheWay(eye, enemy, statues)).toBe(1)
  })

  it('a shatter breaks only its statue, once, for the bonus', () => {
    const a = createStatue({ x: 0, y: 0, z: -40 }, 4, 'drop')
    const b = createStatue({ x: 0, y: 0, z: -70 }, 4, 'drop')
    expect(shatter(a)).toBe(FLASH_FREEZE.shatterBonus)
    expect(shatter(a)).toBe(0)
    expect(standing(a)).toBe(false)
    expect(standing(b)).toBe(true)
    expect(iceInTheWay(eye, enemy, [a, b])).toBe(1)
  })

  it('a fallen statue blocks nothing', () => {
    const s = createStatue({ x: 0, y: 0, z: -50 }, 4, 'sink')
    s.age = FLASH_FREEZE.seconds
    expect(standing(s)).toBe(false)
    expect(iceInTheWay(eye, enemy, [s])).toBe(-1)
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
