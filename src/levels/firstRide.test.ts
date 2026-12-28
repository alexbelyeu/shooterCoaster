import { describe, expect, it } from 'vitest'
import type { RunMode, ScoreEntry } from '@/types/game'
import { DAILY_RULES } from './dailyRules'
import { boardAt, levelCalls } from './barkerCall'
import { firstHeard, isFirstRide } from './firstRide'
import { getLevelConfig } from './LevelRegistry'
import { RUN_SECONDS } from './pacing'

const finished = (level: string): Record<string, ScoreEntry> => ({ [level]: { level, score: 1, maxScore: 1, stars: 0, timestamp: 1 } })

describe('the first ride (#2966)', () => {
  it('is the plain campaign ride of level 1 until one is finished, at any score', () => {
    expect(isFirstRide('level1', { mode: 'campaign' }, {})).toBe(true)
    expect(isFirstRide('level1', { mode: 'campaign' }, finished('level1'))).toBe(false)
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

  it("hears the barker from the call at 21 s, whose board turns at 20 s, and every other ride from the first", () => {
    const calls = levelCalls(getLevelConfig('level1'), 5, RUN_SECONDS)!
    expect(calls[firstHeard(true)].from).toBe(21)
    expect(boardAt(calls, 19.9).next).toBeNull()
    expect(boardAt(calls, 20).next).toBe(calls[firstHeard(true)])
    expect(firstHeard(false)).toBe(0)
  })
})
