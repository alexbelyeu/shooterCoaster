import { describe, expect, it } from 'vitest'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { BOSS_NAMES } from './hudSigns.mjs'

describe('the HUD sign check', () => {
  it("measures every boss's name", () => {
    expect([...BOSS_NAMES].sort()).toEqual(Object.values(BOSS_SPECS).map((b) => b.name).sort())
  })
})
