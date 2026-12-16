import { describe, expect, it } from 'vitest'
import { SCORE_SOURCES, scoreLimits } from '@/levels/scoreLimits'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { GOLDEN_TARGET } from '@/levels/scoring'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import type { LevelConfig } from '@/types/level'

const MEMBERS = ['maxScore', 'maxKills', 'killPoints', 'killWorth', 'killBonus']

describe('score sources', () => {
  it('are every export of the index, each a source with at least one known member', () => {
    expect(SCORE_SOURCES.length).toBeGreaterThan(0)
    for (const source of SCORE_SOURCES) {
      expect(typeof source).toBe('object')
      const keys = Object.keys(source)
      expect(keys.length).toBeGreaterThan(0)
      for (const key of keys) expect(MEMBERS).toContain(key)
    }
  })

  it('leave a level with no enemies, boss or mechanic its own score and the hidden golden target', () => {
    const level1 = getLevelConfig('level1')!
    const bare: LevelConfig = { ...level1, enemies: [], boss: undefined, goldenBalloons: 0, ride: undefined, barkerCall: undefined }
    const multiplier = COMBO_TIERS[TOP_TIER].multiplier
    expect(scoreLimits(bare)).toEqual({
      maxScore: (bare.maxScore + GOLDEN_TARGET.score) * multiplier,
      maxKills: 1,
      maxKillPoints: GOLDEN_TARGET.score * multiplier,
    })
  })
})
