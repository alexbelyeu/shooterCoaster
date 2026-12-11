import { describe, expect, it } from 'vitest'
import { ENEMY_RADII } from '@/entities/spawning/enemyRadii'
import { getAllLevels } from './LevelRegistry'
import { SCORE_VALUES } from './scoring'
import { SCORE_BAND, bandShares, hitChance, modelScore } from './scoreBand'

const shares = () => bandShares(Object.fromEntries(getAllLevels().map((l) => [l.id, modelScore(l.enemies, ENEMY_RADII)])))

describe('score band (#1746)', () => {
  it('hits a wider target more often', () => {
    expect(hitChance(0)).toBe(0)
    expect(hitChance(55)).toBeCloseTo(0.61, 2)
    expect(hitChance(150)).toBeGreaterThan(0.99)
  })

  it('takes the median of an even count as the mean of the middle two', () => {
    expect(bandShares({ a: 1, b: 2, c: 4, d: 8 })).toEqual({ a: 1 / 3, b: 2 / 3, c: 4 / 3, d: 8 / 3 })
  })

  it.each(getAllLevels().map((l) => l.id))('%s scores within the band of the median level', (id) => {
    const share = shares()[id]
    expect(share).toBeGreaterThanOrEqual(SCORE_BAND.min)
    expect(share).toBeLessThanOrEqual(SCORE_BAND.max)
  })

  it('catches Antarctica as it was: snowmen worth 30 and 50 behind hit spheres twice their size (17k a run)', () => {
    const radii = { ...ENEMY_RADII, snowman: 150, snowmanScout: 105, snowmanBrute: 180 }
    const points = { ...SCORE_VALUES, snowman: 30, snowmanBrute: 50 }
    const scores = Object.fromEntries(getAllLevels().map((l) => [l.id, modelScore(l.enemies, radii, points)]))
    expect(bandShares(scores).level4).toBeGreaterThan(SCORE_BAND.max)
  })
})
