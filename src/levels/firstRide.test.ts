import { describe, expect, it } from 'vitest'
import type { RunMode, ScoreEntry } from '@/types/game'
import { DAILY_RULES } from './dailyRules'
import { isFirstRide } from './firstRide'

const finished = (level: string): Record<string, ScoreEntry> => ({ [level]: { level, score: 1, maxScore: 1, stars: 0, timestamp: 1 } })

describe('the first ride (#2966)', () => {
  it('is the plain campaign ride of level 1 until one is finished, at any score', () => {
    expect(isFirstRide('level1', { mode: 'campaign' }, {})).toBe(true)
    expect(isFirstRide('level1', { mode: 'campaign' }, finished('level1'))).toBe(false)
    expect(isFirstRide('level1', { mode: 'campaign' }, finished('level2'))).toBe(false)
    expect(isFirstRide('level2', { mode: 'campaign' }, {})).toBe(false)
  })

  it.each<RunMode>([
    { mode: 'campaign', beat: 0 },
    { mode: 'campaign', beat: 900, guest: true },
    { mode: 'campaign', rule: DAILY_RULES[0] },
    { mode: 'daily', dateKey: '2026-12-28' },
    { mode: 'bossRush', stage: 0, seconds: 0 },
    { mode: 'grandTour', stage: 0, score: 0 },
    { mode: 'pass', names: ['A', 'B'], order: [0, 1], scores: [], beat: 0 },
    { mode: 'together', pads: 2 },
  ])('is never another mode: $mode', (mode) => {
    expect(isFirstRide('level1', mode, {})).toBe(false)
  })
})
