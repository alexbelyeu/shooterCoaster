import { describe, expect, it } from 'vitest'
import { getAllLevels } from './LevelRegistry'
import { levelMedals } from './medals'
import { bookCount, foundLine, spotsIn } from './spotted'
import { loadWorld } from './environments/worlds'

const levels = getAllLevels()

describe("the spotter's book (#2656)", () => {
  it.each(levels)('has a place for everything $id hides, and nothing else', async (level) => {
    const world = await loadWorld(level.biome)
    const hides = (['rareSight', 'nightSight', 'champion'] as const).filter((spot) => world[spot])
    expect(spotsIn(level).filter((spot) => spot !== 'hiddenGold')).toEqual(hides)
    expect(levelMedals(level.id).map((m) => m.id)).toContain('hiddenGold')
  })

  it('counts the finds, and only those, among what is saved beside the medals', () => {
    const { total } = bookCount(levels, {})
    expect(total).toBe(levels.flatMap(spotsIn).length)
    expect(bookCount(levels, { level1: ['hiddenGold', 'sharpshooter'], level7: ['rareSight', 'nightSight'], gone: ['rareSight'] })).toEqual({ found: 2, total })
  })

  it('tells the results of first finds only', () => {
    expect(foundLine(['goldenTarget'], ['sharpshooter'])).toBeNull()
    expect(foundLine(['goldenTarget'], ['hiddenGold'], ['hiddenGold'])).toBeNull()
    expect(foundLine(['champion'], [])).toBe("Your first hit on the champion! It's in your spotter's book.")
    expect(foundLine(['nightSight'], ['hiddenGold'])).toBe("Your first hit on the night sight and the Hidden Gold! They're in your spotter's book.")
  })
})
