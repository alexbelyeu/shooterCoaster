import { describe, expect, it } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { levelMedals } from '@/levels/medals'
import type { ScoreEntry } from '@/types/game'
import { buildLevelCards } from './levelSelectModel'
import { buildPrizeShelf, SHELF_ROW, shelfLine } from './prizeShelf'

const worlds = getAllLevels()
const entry = (level: string, stars: number): ScoreEntry => ({ level, score: 1000, maxScore: 0, stars, timestamp: 0 })
const cardsFor = (scores: Record<string, ScoreEntry>, medals: Record<string, string[]> = {}) =>
  buildLevelCards(worlds, scores, () => true, {}, medals, levelMedals)

describe('buildPrizeShelf', () => {
  const hooks = worlds.length * 4

  it('hangs only empty hooks, one row of them on the narrow shelf, with nothing won', () => {
    const shelf = buildPrizeShelf(cardsFor({}))
    expect(shelf).toMatchObject({ won: 0, stars: 0, gold: 0 })
    expect(shelf.hooks).toHaveLength(hooks)
    expect(shelf.hooks.every((h) => h.prize === null)).toBe(true)
    expect(shelf.hooks.filter((h) => !h.spare)).toHaveLength(SHELF_ROW)
    expect(shelfLine(shelf)).toBe('Win a star, take a prize home')
  })

  it('hangs one prize per star and per Hidden Gold in the save, won ones first in world order', () => {
    const [a, b, c] = worlds
    const scores = { [a.id]: entry(a.id, 3), [b.id]: entry(b.id, 1), [c.id]: entry(c.id, 2) }
    const shelf = buildPrizeShelf(cardsFor(scores, { [b.id]: ['hiddenGold'], [a.id]: [levelMedals(a.id)[0].id] }))
    expect(shelf).toMatchObject({ won: 7, stars: 6, gold: 1 })
    expect(shelf.hooks.slice(0, 8).map((h) => h.prize)).toEqual(['pennant', 'goldfish', 'plush', 'pennant', 'duck', 'pennant', 'goldfish', null])
    expect(shelf.hooks.slice(0, 7).map((h) => h.levelId)).toEqual([a.id, a.id, a.id, b.id, b.id, c.id, c.id])
    expect(shelf.hooks[4].title).toBe(`${b.name}, Hidden Gold`)
    expect(shelf.hooks[1].title).toBe(`${a.name}, second star`)
    expect(shelf.hooks.findIndex((h) => h.spare)).toBe(SHELF_ROW)
    expect(shelfLine(shelf)).toBe(`7 of ${hooks} prizes won`)
  })

  it('fills every hook when every star and Hidden Gold is won', () => {
    const scores = Object.fromEntries(worlds.map((w) => [w.id, entry(w.id, 3)]))
    const medals = Object.fromEntries(worlds.map((w) => [w.id, levelMedals(w.id).map((m) => m.id)]))
    const shelf = buildPrizeShelf(cardsFor(scores, medals))
    expect(shelf).toMatchObject({ won: hooks, stars: worlds.length * 3, gold: worlds.length })
    expect(shelf.hooks.every((h) => h.prize !== null && !h.spare)).toBe(true)
    expect(new Set(shelf.hooks.map((h) => h.prize))).toEqual(new Set(['pennant', 'goldfish', 'plush', 'duck']))
    expect(shelfLine(shelf)).toBe('You cleaned out the booth')
  })

  it('counts no prize on a locked world, whatever the save says', () => {
    const [a] = worlds
    const cards = buildLevelCards(worlds, { [a.id]: entry(a.id, 3) }, () => false, {}, { [a.id]: ['hiddenGold'] }, levelMedals)
    expect(buildPrizeShelf(cards)).toMatchObject({ won: 0, stars: 0, gold: 0 })
  })
})
