import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getAllLevels } from '@/levels/LevelRegistry'
import { GUN_FINISHES, finishOpen, finishWon, gunFinish } from './gunFinish'

const luma = (hex: string) => {
  const { r, g, b } = new THREE.Color(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

describe('gun finishes (#2560)', () => {
  it('takes 3, 8, 14, 20, 25 and 30 stars, all there to win', () => {
    expect(GUN_FINISHES.filter((f) => !f.stamps).map((f) => f.stars)).toEqual([0, 3, 8, 14, 20, 25, 30])
    expect(getAllLevels().length * 3).toBeGreaterThanOrEqual(30)
  })

  it('names the finish a run\'s new stars won, and none twice', () => {
    const won = (before: number, after: number) => finishWon({ stars: before, stamps: 0 }, { stars: after, stamps: 0 })?.id
    expect(won(1, 3)).toBe('tin')
    expect(won(3, 3)).toBeUndefined()
    expect(won(3, 6)).toBeUndefined()
    expect(won(27, 30)).toBe('gold')
  })

  it('gives the stamp finish for five stamps in a week and for no number of stars (#2625)', () => {
    const ink = gunFinish('ink')
    expect(finishOpen(ink, { stars: 30, stamps: 4 })).toBe(false)
    expect(finishOpen(ink, { stars: 0, stamps: 5 })).toBe(true)
    expect(finishWon({ stars: 2, stamps: 4 }, { stars: 2, stamps: 5 })).toBe(ink)
    expect(finishWon({ stars: 2, stamps: 5 }, { stars: 2, stamps: 6 })).toBeUndefined()
  })

  it('falls back to the house gun for an id it does not know', () => {
    expect(gunFinish('chrome').id).toBe('house')
    expect(gunFinish('brass').name).toBe('Brass')
  })

  it('is never darker than the house gun, which the light floor was tuned on (#2294)', () => {
    const [house, ...won] = GUN_FINISHES
    for (const f of won) {
      expect(luma(f.body), f.id).toBeGreaterThanOrEqual(luma(house.body))
      expect(luma(f.dark), f.id).toBeGreaterThanOrEqual(luma(house.dark))
    }
  })
})
