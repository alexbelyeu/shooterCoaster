import { describe, expect, it } from 'vitest'
import { LEVEL_LIMITS } from '../../api/_lib/levelLimits'
import type { RunMode } from '@/types/game'
import { dareToken } from '@/ui/share'
import { dailyLevel, dailySeed } from './daily'
import { dailyMode } from './dailyRules'
import { dareFromQuery, dareNow } from './dare'
import { getAllLevels } from './LevelRegistry'

const read = (token: string) => dareFromQuery(`?utm_source=share&dare=${encodeURIComponent(token)}`)
const sent = (mode: RunMode, extra: Partial<Parameters<typeof dareToken>[0]> = {}) =>
  read(dareToken({ levelId: 'level3', score: 12_450, seed: 0xffffffff, variant: 'day', mode, ...extra }))
const plain = { levelId: 'level3', score: 12_450, seed: 0xffffffff, night: false, dateKey: null, ruled: false }

describe('a shared link, written and read back (#2559)', () => {
  it('carries the level, the score, the seed and the night', () => {
    expect(sent({ mode: 'campaign' })).toEqual(plain)
    expect(sent({ mode: 'campaign' }, { variant: 'night' })).toEqual({ ...plain, night: true })
    for (const { id, maxScore } of getAllLevels()) expect(sent({ mode: 'campaign' }, { levelId: id, score: maxScore }), id).toMatchObject({ levelId: id, score: maxScore })
  })

  it('sends a ride under a called house rule as the plain ride with no score', () => {
    const rule = { id: 'night', line: 'x', variant: 'night' } as const
    expect(sent({ mode: 'campaign', rule }, { variant: 'night' })).toEqual({ ...plain, score: 0 })
  })

  it("is that day's Daily Run until the day is over, then a plain dare without a house rule's score", () => {
    const today = (key: string) => {
      const dare = sent(dailyMode(key), { levelId: dailyLevel(key), seed: dailySeed(key) })!
      return [`${key}T23:59:59Z`, '2027-02-01T00:00:00Z'].map((at) => dareNow(dare, new Date(at)))
    }
    expect(today('2026-12-24')).toEqual([{ daily: true, beat: 12_450 }, { daily: false, beat: 12_450 }])
    expect(today('2027-01-05')).toEqual([{ daily: true, beat: 12_450 }, { daily: false, beat: 0 }])
  })
})

describe('an edited or broken link', () => {
  it('is no dare', () => {
    const over = LEVEL_LIMITS.level3.maxScore + 1
    const broken = [
      '', 'level3', 'level3.100', 'level99.100.1', 'constructor.100.1', 'level3.lots.1', 'level3.-5.1', 'level3.1e3.1', 'level3.100.x',
      `level3.${over}.1`, 'level3.100.4294967296', 'level3.100.1.x', 'level3.100.1.n.n', ' level3.100.1', 'level3.100.1<b>',
      'level3.100.1.2026-12-24', 'level3.100.1.2026-99-99', 'level1.1.1.1969-12-31', 'level1.1.1.0001-01-01',
    ]
    for (const token of broken) expect(read(token), token).toBeNull()
    expect(dareFromQuery('')).toBeNull()
    expect(dareFromQuery('?dare=%E0%A4%A')).toBeNull()
  })
})
