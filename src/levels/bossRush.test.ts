import { describe, expect, it } from 'vitest'
import { getAllLevels } from './LevelRegistry'
import {
  RUSH_STARS,
  STAGE_LEAD_SECONDS,
  bestAfter,
  bestOn,
  formatRushTime,
  isNewBest,
  rushKey,
  rushStages,
  rushTimeLine,
  rushUnlocked,
  sanitizeRushBest,
  stageSeconds,
  stagesCleared,
  rushComplete,
} from './bossRush'

describe('boss rush', () => {
  it('has a stage for every shipped level with a boss, in campaign order, starting before its boss', () => {
    const levels = getAllLevels()
    const stages = rushStages(levels)
    expect(stages.map((s) => s.levelId)).toEqual(levels.filter((l) => l.boss).map((l) => l.id))
    expect(stages.length).toBeGreaterThan(1)
    for (const stage of stages) {
      const boss = levels.find((l) => l.id === stage.levelId)!.boss!
      expect(stage.startAt).toBe(boss.at - STAGE_LEAD_SECONDS)
    }
  })

  it('skips a level without a boss and never starts before the ride does', () => {
    const stages = rushStages([
      { id: 'a', boss: { type: 'kraken', at: 40 } },
      { id: 'b' },
      { id: 'c', boss: { type: 'yeti', at: 2 } },
    ])
    expect(stages).toEqual([
      { levelId: 'a', startAt: 40 - STAGE_LEAD_SECONDS },
      { levelId: 'c', startAt: 0 },
    ])
  })

  it('opens with one star on every level (#2356)', () => {
    const levels = getAllLevels()
    const all = (n: number) => () => n
    expect(rushUnlocked(levels, all(RUSH_STARS))).toBe(true)
    expect(rushUnlocked(levels, all(RUSH_STARS - 1))).toBe(false)
    const last = levels[levels.length - 1].id
    expect(rushUnlocked(levels, (id) => (id === last ? 0 : 3))).toBe(false)
    expect(rushUnlocked([], all(RUSH_STARS))).toBe(false)
  })

  it('times a stage from its start, and counts the stages cleared', () => {
    const stage = { levelId: 'a', startAt: 35 }
    expect(stageSeconds(stage, 52.5)).toBe(17.5)
    expect(stageSeconds(stage, 30)).toBe(0)
    expect(stagesCleared(0, false)).toBe(0)
    expect(stagesCleared(2, true)).toBe(3)
  })

  it('is complete only once the last stage\'s boss is beaten', () => {
    expect(rushComplete(7, true, 8)).toBe(true)
    expect(rushComplete(7, false, 8)).toBe(false)
    expect(rushComplete(2, true, 8)).toBe(false)
  })

  it('keeps the fastest whole rush as the best, never a lost one however short', () => {
    expect(isNewBest(100, null)).toBe(true)
    expect(isNewBest(99, 100)).toBe(true)
    expect(isNewBest(100, 100)).toBe(false)
    const best = { seconds: 100, stages: 'a,b' }
    expect(bestAfter(null, 120, true, 'a,b')).toEqual({ seconds: 120, stages: 'a,b' })
    expect(bestAfter(best, 90, true, 'a,b')).toEqual({ seconds: 90, stages: 'a,b' })
    expect(bestAfter(best, 110, true, 'a,b')).toBe(best)
    expect(bestAfter(best, 20, false, 'a,b')).toBe(best)
    expect(bestAfter(null, 20, false, 'a,b')).toBe(null)
  })

  it('counts a best set on another stage list as no best once a boss level is added (#1221)', () => {
    const before = rushStages([
      { id: 'a', boss: { type: 'kraken', at: 30 } },
      { id: 'b', boss: { type: 'kraken', at: 40 } },
    ])
    const after = rushStages([
      { id: 'a', boss: { type: 'kraken', at: 30 } },
      { id: 'b', boss: { type: 'kraken', at: 40 } },
      { id: 'c', boss: { type: 'kraken', at: 50 } },
    ])
    expect(rushKey(before)).toBe('a,b')
    expect(rushKey(after)).toBe('a,b,c')
    const old = bestAfter(null, 60, true, rushKey(before))
    expect(bestOn(old, rushKey(before))).toBe(60)
    expect(bestOn(old, rushKey(after))).toBe(null)
    // A first whole rush over the longer list is a best however slow, and replaces the old one.
    expect(bestAfter(old, 200, true, rushKey(after))).toEqual({ seconds: 200, stages: 'a,b,c' })
    // A lost rush over the longer list keeps the old best saved (and still counting on its own list).
    expect(bestAfter(old, 20, false, rushKey(after))).toBe(old)
  })

  it('reads a saved best back only with a positive time and its stages, dropping a bare number', () => {
    expect(sanitizeRushBest({ seconds: 95.25, stages: 'a,b' })).toEqual({ seconds: 95.25, stages: 'a,b' })
    for (const bad of [95.25, 0, '95', null, undefined, {}, { seconds: 95 }, { seconds: 95, stages: '' }, { seconds: -3, stages: 'a' }, { seconds: Number.NaN, stages: 'a' }, { seconds: Infinity, stages: 'a' }, { seconds: '95', stages: 'a' }])
      expect(sanitizeRushBest(bad)).toBe(null)
  })

  it('puts the time so far under the score in whole seconds, beside the best time once there is one (#3021)', () => {
    expect(rushTimeLine(0, null)).toBe('0:00 on the clock')
    expect(rushTimeLine(83.99, null)).toBe('1:23 on the clock')
    expect(rushTimeLine(83.99, 192.45)).toBe('1:23, best 3:12.4')
    expect(rushTimeLine(600.1, 192.45)).toBe('10:00, best 3:12.4')
  })

  it('shows a time as minutes, seconds and tenths, rounded down', () => {
    expect(formatRushTime(0)).toBe('0:00.0')
    expect(formatRushTime(9.99)).toBe('0:09.9')
    expect(formatRushTime(83.45)).toBe('1:23.4')
    expect(formatRushTime(600.1)).toBe('10:00.1')
  })
})
