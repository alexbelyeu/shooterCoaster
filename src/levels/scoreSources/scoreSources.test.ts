import { describe, expect, it } from 'vitest'
import { SCORE_SOURCES, scoreLimits } from '@/levels/scoreLimits'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { ECHO_KILL, GOLDEN_TARGET, NIGHT_SIGHT } from '@/levels/scoring'
import { echo } from './echo'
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

  it('leave a level with no enemies, boss or mechanic its own score, the hidden golden target and what comes out in its world', () => {
    const level1 = getLevelConfig('level1')!
    const bare: LevelConfig = { ...level1, enemies: [], boss: undefined, goldenBalloons: 0, ride: undefined, barkerCall: undefined, mechanics: undefined }
    const multiplier = COMBO_TIERS[TOP_TIER].multiplier
    expect(scoreLimits(bare)).toEqual({
      maxScore: (bare.maxScore + GOLDEN_TARGET.score + NIGHT_SIGHT.maxVisits * NIGHT_SIGHT.score) * multiplier,
      maxKills: 1,
      maxKillPoints: GOLDEN_TARGET.score * multiplier,
    })
  })

  it("give every bat an \"Echo!\" where the Singing Geode's song can reach it, and only the dark waves' elsewhere", () => {
    const level10 = getLevelConfig('level10')!
    const bats = level10.enemies.filter((w) => w.type === 'bat')
    const dark = bats.filter((w) => w.echo).reduce((n, w) => n + w.count, 0)
    const lit = bats.reduce((n, w) => n + w.count, 0) - dark
    expect(dark).toBeGreaterThan(0)
    expect(lit).toBeGreaterThan(0)
    // level.maxScore counts the dark waves' (`echoCount`); the song's reach adds the rest.
    expect(echo.maxScore!(level10)).toBe(lit * ECHO_KILL.score)
    const litWave = bats.find((w) => !w.echo)!
    expect(echo.killBonus!(level10, litWave)).toBe(ECHO_KILL.score)

    const songless: LevelConfig = { ...level10, id: 'songless', mechanics: undefined }
    expect(echo.maxScore!(songless)).toBe(0)
    expect(echo.killBonus!(songless, litWave)).toBe(0)
    expect(echo.killBonus!(songless, bats.find((w) => w.echo)!)).toBe(ECHO_KILL.score)
  })
})
