import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getAllLevels } from '@/levels/LevelRegistry'
import { GUN_FINISHES, finishWon, gunFinish } from './gunFinish'

const luma = (hex: string) => {
  const { r, g, b } = new THREE.Color(hex)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

describe('gun finishes (#2560)', () => {
  it('takes 3, 8, 14, 20, 25 and 30 stars, all there to win', () => {
    expect(GUN_FINISHES.map((f) => f.stars)).toEqual([0, 3, 8, 14, 20, 25, 30])
    expect(getAllLevels().length * 3).toBeGreaterThanOrEqual(30)
  })

  it('names the finish a run\'s new stars won, and none twice', () => {
    expect(finishWon(1, 3)?.id).toBe('tin')
    expect(finishWon(3, 3)).toBeUndefined()
    expect(finishWon(3, 6)).toBeUndefined()
    expect(finishWon(27, 30)?.id).toBe('gold')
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
