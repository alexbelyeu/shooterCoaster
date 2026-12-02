import { describe, expect, it } from 'vitest'
import { getAllLevels } from './LevelRegistry'
import { RUSH_STARS } from './bossRush'
import { isNewTourBest, sanitizeTourBest, tourBestAfter, tourBestOn, tourKey, tourStages, tourUnlocked } from './grandTour'

describe('grand tour', () => {
  it('has a stage for every shipped level in campaign order, the last world alone with its boss', () => {
    const levels = getAllLevels()
    const stages = tourStages(levels)
    expect(stages.map((s) => s.levelId)).toEqual(levels.map((l) => l.id))
    expect(stages.slice(0, -1).every((s) => !s.boss)).toBe(true)
    expect(stages[stages.length - 1].boss).toBe(levels[levels.length - 1].boss !== undefined)
  })

  it('keeps no boss on any stage, the last one included, when that level has none', () => {
    expect(tourStages([{ id: 'a', boss: { type: 'kraken', at: 40 } }, { id: 'b' }])).toEqual([
      { levelId: 'a', boss: false },
      { levelId: 'b', boss: false },
    ])
    expect(tourStages([])).toEqual([])
  })

  it('opens with 3 stars on every level', () => {
    const levels = [{ id: 'a' }, { id: 'b' }]
    expect(tourUnlocked(levels, () => RUSH_STARS)).toBe(true)
    expect(tourUnlocked(levels, (id) => (id === 'b' ? RUSH_STARS - 1 : RUSH_STARS))).toBe(false)
    expect(tourUnlocked([], () => RUSH_STARS)).toBe(false)
  })

  it('keeps the highest score, and a best set over other worlds counts as none', () => {
    const before = tourKey(tourStages([{ id: 'a' }, { id: 'b' }]))
    const after = tourKey(tourStages([{ id: 'a' }, { id: 'b' }, { id: 'c' }]))
    expect(before).toBe('a,b')
    const best = tourBestAfter(null, 5000, before)
    expect(best).toEqual({ score: 5000, stages: before })
    expect(tourBestAfter(best, 4000, before)).toBe(best)
    expect(tourBestAfter(best, 6000, before)).toEqual({ score: 6000, stages: before })
    expect(tourBestOn(best, after)).toBe(null)
    expect(tourBestAfter(best, 100, after)).toEqual({ score: 100, stages: after })
    expect(tourBestAfter(null, 0, after)).toBe(null)
    expect(isNewTourBest(1, null)).toBe(true)
    expect(isNewTourBest(5000, 5000)).toBe(false)
  })

  it('reads back only a whole saved best', () => {
    expect(sanitizeTourBest({ score: 1200, stages: 'a,b' })).toEqual({ score: 1200, stages: 'a,b' })
    for (const bad of [null, 1200, { score: 0, stages: 'a' }, { score: Infinity, stages: 'a' }, { score: 5, stages: '' }, { stages: 'a' }]) {
      expect(sanitizeTourBest(bad)).toBe(null)
    }
  })
})
