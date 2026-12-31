import { describe, expect, it } from 'vitest'
import { cityLit } from './cityLights'
import { ROGUE_WAVE } from './rogueWave.hot'

describe("the Sunken City's lights by night (#3189)", () => {
  it('are out while the Rogue Wave rolls in, and in a level without one', () => {
    for (const tau of [-Infinity, -ROGUE_WAVE.riseSeconds - 1, -2]) expect(cityLit(tau), `${tau}`).toBe(0)
  })

  it('climb as it breaks open for the car, are up by its crest and stay up', () => {
    expect(cityLit((ROGUE_WAVE.openFrom + ROGUE_WAVE.openTo) / 2)).toBeCloseTo(0.5)
    for (const tau of [0, ROGUE_WAVE.breakSeconds + 1]) expect(cityLit(tau), `${tau}`).toBe(1)
  })
})
