import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { packWall, roundNumbers, unpackWalls } from '@/levels/rideData'
import { GYM_LEVEL_WALLS } from './gymLevel'
import { GYM_WALLS } from './walls'

// Level 6's track is checked with the other generated rides (`src/levels/rideLevels.test.ts`); its walls ship beside it.
describe('gym level walls', () => {
  it('are the blockout’s walls (regenerate with `node scripts/gen-ride-levels.mjs level6`)', () => {
    expect(GYM_LEVEL_WALLS).toEqual(unpackWalls(roundNumbers(GYM_WALLS).map(packWall)))
  })

  it('are what level 6 climbs', () => {
    expect(shippedLevel('level6').walls).toEqual(GYM_LEVEL_WALLS)
  })
})
