import { describe, expect, it } from 'vitest'
import { HIDDEN_GOLD_ID, LEVEL_MEDALS, levelMedals, type MedalRun } from './medals'
import { nextMedalLine } from './nextMedal'
import { NO_RUN } from '@/testing/noRun'

/** The line with only `id` left to win on the level. */
const only = (levelId: string, id: string, run: Partial<MedalRun> = {}, turned?: { to: 'night' | 'day' }) =>
  nextMedalLine(levelId, { ...NO_RUN, ...run }, levelMedals(levelId).map((m) => m.id).filter((m) => m !== id), turned)

describe('nextMedalLine', () => {
  it('times a boss beaten too slowly, and asks for one that got away', () => {
    expect(only('level3', 'krakenTamer', { bossSeconds: 14.01 })).toBe('Kraken Tamer went begging by 1 second')
    expect(only('level3', 'krakenTamer', { bossSeconds: 16.4 })).toBe('Kraken Tamer went begging by 3 seconds')
    expect(only('level3', 'krakenTamer')).toBe('Still up for grabs: Kraken Tamer. Beat the Kraken in 14 seconds.')
  })

  it('counts the hits a chain fell short', () => {
    expect(only('level7', HIDDEN_GOLD_ID, {}, { to: 'day' })).toMatch(/ by night\.$/)
    expect(only('level1', 'hotStreak', { bestCombo: 99 })).toBe('Hot Streak went begging by 1 hit')
    expect(only('level7', HIDDEN_GOLD_ID, {}, { to: 'day' })).toMatch(/ by night\.$/)
    expect(only('level1', 'hotStreak', { bestCombo: 1 })).toBe('Hot Streak went begging by 99 hits')
    expect(only('level7', HIDDEN_GOLD_ID, {}, { to: 'day' })).toMatch(/ by night\.$/)
    expect(only('level1', 'hotStreak')).toBe('Still up for grabs: Hot Streak. Chain 100 hits in a row.')
  })

  it("counts a Frenzy's misses, and asks for a Frenzy when there was none", () => {
    expect(only('level3', 'steadyHand', { frenzyShots: 20, frenzyHits: 19 })).toBe('Steady Hand went begging by 1 shot')
    expect(only('level3', 'steadyHand', { frenzyShots: 20, frenzyHits: 1 })).toBe('Steady Hand went begging by 19 shots')
    expect(only('level3', 'steadyHand')).toBe('Still up for grabs: Steady Hand. Miss nothing through a Frenzy.')
  })

  it('counts the hits a sharp eye lacked, or the shots when it fired too few', () => {
    expect(only('level2', 'deadEye', { shotsFired: 100, hits: 69 })).toBe('Dead Eye went begging by 1 hit')
    expect(only('level2', 'deadEye', { shotsFired: 100, hits: 1 })).toBe('Dead Eye went begging by 69 hits')
    expect(only('level2', 'deadEye', { shotsFired: 29, hits: 29 })).toBe('Dead Eye went begging by 1 shot')
    const ask = 'Still up for grabs: Dead Eye. Hit 7 shots in 10, firing 30 or more.'
    expect(only('level2', 'deadEye', { shotsFired: 29, hits: 5 })).toBe(ask)
    expect(only('level2', 'deadEye')).toBe(ask)
  })

  it('counts the climbers hit on the hard way round, and asks for it when not taken', () => {
    expect(only('level6', 'cleanClimb', { route: 'hard', bystandersHit: 1 })).toBe('Clean Climb went begging by 1 climber')
    expect(only('level6', 'cleanClimb', { route: 'hard', bystandersHit: 9 })).toBe('Clean Climb went begging by 9 climbers')
    expect(only('level6', 'cleanClimb')).toBe('Still up for grabs: Clean Climb. Take the V8 way round and hit no climber.')
  })

  it('counts a set piece asked for more than once, and asks for one not begun', () => {
    expect(only('level1', 'goldRush', { feats: ['goldenBalloon', 'goldenBalloon'] })).toBe('Gold Rush went begging by 1 balloon')
    expect(only('level7', 'gridlock', { feats: ['Blind!'] })).toBe('Lights Out went begging by 7 drones')
    expect(only('level3', 'tidalChain')).toBe('Still up for grabs: Whale of a Time. Cut the whale free of her net.')
  })

  it("has a unit for every medal it can count that its feat's kind doesn't name", () => {
    for (const { feat, unit, id } of Object.values(LEVEL_MEDALS).flat())
      if (feat.kind === 'cleanRoute' || (feat.kind === 'setPiece' && feat.count > 1)) expect(unit, id).toBeTruthy()
  })

  it('says no more of a Hidden Gold than its medal does, and sends a night rider back by day', () => {
    expect(only('level1', HIDDEN_GOLD_ID)).toBe('Still up for grabs: Hidden Gold. Spot the gold bullseye in the park.')
    expect(only('level1', HIDDEN_GOLD_ID, {}, { to: 'night' })).toBe('Still up for grabs: Hidden Gold. Spot the gold bullseye in the park by day.')
    expect(only('level7', HIDDEN_GOLD_ID, {}, { to: 'day' })).toMatch(/ by night\.$/)
    expect(only('level1', 'hotStreak', {}, { to: 'night' })).not.toContain('by day')
  })

  it('names the nearest miss, the Hidden Gold last', () => {
    const run = { ...NO_RUN, bossSeconds: 24, bestCombo: 90 }
    expect(nextMedalLine('level1', run, [])).toContain('Hot Streak')
    expect(nextMedalLine('level1', run, ['hotStreak'])).toContain('Blimp Buster')
    expect(nextMedalLine('level1', NO_RUN, [])).toContain('Gold Rush')
  })

  it('has nothing to ask with every medal won, before or by this run, or without a run', () => {
    expect(nextMedalLine('level1', NO_RUN, levelMedals('level1').map((m) => m.id))).toBeNull()
    expect(nextMedalLine('level1', { ...NO_RUN, bestCombo: 100 }, ['goldRush', 'blimpBuster', HIDDEN_GOLD_ID])).toBeNull()
    expect(nextMedalLine('level1', null, [])).toBeNull()
  })
})
