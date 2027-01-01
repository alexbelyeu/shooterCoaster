import { withPreviewWorlds } from '@/testing/previewWorlds'
import { turnedRide } from '@/levels/environments/nightPreset'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getAllLevels, getLevelConfig, previousLevel } from '@/levels/LevelRegistry'
import type { ScoreEntry } from '@/types/game'
import { EMPTY_CARD, dailyLevel } from '@/levels/daily'
import { DAILY_RULES } from '@/levels/dailyRules'
import { levelMedals } from '@/levels/medals'
import { rushKey, rushStages } from '@/levels/bossRush'
import { buildDailyCard } from './dailyCard'
import {
  buildRushCard,
  buildTourCard,
  buildLevelCards,
  medalsLine,
  navigateCards,
  nextLevelIndex,
  turnedPostcardSky,
  totalStars,
  wallColumns,
  worldStill,
  type CardRect,
  type LevelSelectSource,
} from './levelSelectModel'

const levels: LevelSelectSource[] = [
  { id: 'a', name: 'Alpha', description: '', biome: 'themePark', nextLevel: 'b' },
  { id: 'b', name: 'Bravo', description: '', biome: 'mine', nextLevel: 'c' },
  { id: 'c', name: 'Charlie', description: '', biome: 'ocean', nextLevel: null },
]

const entry = (level: string, score: number, stars: number): ScoreEntry => ({
  level, score, maxScore: 0, stars, timestamp: 0,
})

describe('buildLevelCards', () => {
  it('reports stars, best score and the level that unlocks a locked card', () => {
    const scores = { a: entry('a', 800, 2) }
    const unlocked = (id: string) => id === 'a' || id === 'b'
    const cards = buildLevelCards(levels, scores, unlocked, {})
    expect(cards.map((c) => [c.id, c.unlocked, c.stars, c.bestScore, c.unlockedBy])).toEqual([
      ['a', true, 2, 800, null],
      ['b', true, 0, 0, null],
      ['c', false, 0, 0, 'Bravo'],
    ])
    expect(totalStars(cards)).toEqual({ earned: 2, max: 9 })
  })

  it('counts at most three stars a level, and none on a locked one (#2580)', () => {
    const scores = { a: entry('a', 800, 7), c: entry('c', 800, 3) }
    expect(totalStars(buildLevelCards(levels, scores, (id) => id !== 'c', {}))).toEqual({ earned: 3, max: 9 })
  })

  it('offers the turned-over ride on a level with 3 stars, in a world that has one (#829)', () => {
    const night = (scores: Record<string, ScoreEntry>, unlocked = (id: string) => id !== 'c') =>
      buildLevelCards(levels, scores, unlocked, {}).map((c) => !!c.turned)
    expect(night({ a: entry('a', 900, 3), b: entry('b', 900, 3) })).toEqual([true, true, false])
    expect(night({ a: entry('a', 900, 2) })).toEqual([false, false, false])
    expect(night({ a: entry('a', 900, 3) }, () => false)).toEqual([false, false, false])
    const level1 = getAllLevels().filter((l) => l.id === 'level1')
    expect(buildLevelCards(level1, { level1: entry('level1', 2000, 3) }, () => true, {})[0].turned?.name).toBe('Night Ride')
    // An old save's three stars on the two dark worlds are enough (#2769)
    for (const [id, name] of [['level7', 'Sunrise Ride'], ['level10', 'Day Shift']]) {
      const level = getAllLevels().filter((l) => l.id === id)
      expect(buildLevelCards(level, { [id]: entry(id, 2000, 3) }, () => true, {})[0].turned?.name).toBe(name)
    }
  })

  it("shows an open level's four medals, the won ones lit, and none on a locked one", () => {
    const [level1, level2] = getAllLevels()
    const cards = buildLevelCards([level1, level2], {}, (id) => id === 'level1', {}, { level1: ['hotStreak'], level2: ['deadEye'] }, levelMedals)
    expect(cards[0].medals.map((m) => [m.id, m.earned])).toEqual([['goldRush', false], ['blimpBuster', false], ['hotStreak', true], ['hiddenGold', false]])
    expect(cards[1].medals).toEqual([])
    expect(medalsLine(cards[0].medals)).toBe(
      '1 of 4 medals. Gold Rush: Pop all 3 golden balloons. Blimp Buster: Bring the Golden Blimp down in 12 seconds. Hot Streak, won. ' +
        'Hidden Gold: Spot the gold bullseye in the park',
    )
    expect(medalsLine(buildLevelCards([level1], {}, () => true, {}, {}, levelMedals)[0].medals)).toMatch(/^0 of 4 medals\. Gold Rush: /)
    expect(medalsLine([])).toBe('0 of 0 medals')
  })

  it('shows the top initials of an open level only', () => {
    const top = (initials: string) => [{ initials, score: 900, stars: 2, date: 0 }]
    const boards = { a: top('BOB'), c: top('EVE') }
    const cards = buildLevelCards(levels, { a: entry('a', 900, 2) }, (id) => id !== 'c', boards)
    expect(cards.map((c) => c.bestInitials)).toEqual(['BOB', null, null])
  })

  it('takes the best score and its initials from the same entry when the board and the save disagree', () => {
    const board = { a: [{ initials: 'ZED', score: 700, stars: 2, date: 1 }] }
    const scores = { a: entry('a', 900, 2), b: entry('b', 400, 1) }
    const cards = buildLevelCards(levels, scores, (id) => id !== 'c', board)
    expect(cards.map((c) => [c.bestScore, c.bestInitials])).toEqual([
      [700, 'ZED'],
      [400, null],
      [0, null],
    ])
  })

  it('never counts stars on a locked level and clamps bad saves', () => {
    const scores = { a: entry('a', 10, 7), c: entry('c', 99, 3) }
    const cards = buildLevelCards(levels, scores, (id) => id === 'a', {})
    expect(cards[0].stars).toBe(3)
    expect(cards[2].stars).toBe(0)
    expect(cards[2].bestScore).toBe(0)
  })

  it('covers every registered level with 3 stars each', () => {
    const all = getAllLevels()
    const cards = buildLevelCards(all, {}, (id) => id === all[0].id, {})
    expect(totalStars(cards)).toEqual({ earned: 0, max: all.length * 3 })
    expect(cards.slice(1).every((c) => c.unlockedBy !== null)).toBe(true)
  })

  it('a locked card names the level the unlock rule waits on (previousLevel)', () => {
    const all = getAllLevels()
    const cards = buildLevelCards(all, {}, (id) => id === all[0].id, {})
    for (const c of cards.slice(1)) expect(c.unlockedBy, c.id).toBe(getLevelConfig(previousLevel(c.id)!)!.name)
  })
})

describe('turnedPostcardSky', () => {
  it("paints the turned-over ride's zenith down to its horizon", () => {
    expect(turnedPostcardSky(turnedRide('themePark')!)).toBe('linear-gradient(#060a1f, #26305a)')
  })
})

describe('nextLevelIndex', () => {
  const all = getAllLevels()
  const starred = (ids: string[], stars: number) => Object.fromEntries(ids.map((id) => [id, entry(id, 100, stars)]))
  /** The chain's unlock rule over `scores`, as the store's `isLevelUnlocked`. */
  const cardsFor = (scores: Record<string, ScoreEntry>, from: LevelSelectSource[] = all) =>
    buildLevelCards(from, scores, (id) => {
      const prev = previousLevel(id, from)
      return prev === null || (scores[prev]?.stars ?? 0) >= 1
    }, {})
  const next = (scores: Record<string, ScoreEntry>, lastLevel: string | null, from: LevelSelectSource[] = all) => {
    const cards = cardsFor(scores, from)
    return cards[nextLevelIndex(cards, lastLevel)].id
  }

  it('starts a new player on the first level, whatever was played last', () => {
    expect(next({}, null)).toBe('level1')
    expect(next({}, 'level2')).toBe('level1')
  })

  it('goes to the first unlocked level without a star', () => {
    expect(next(starred(['level1', 'level2'], 1), 'level1')).toBe('level3')
    expect(next({ a: entry('a', 1, 3), b: entry('b', 0, 0) }, 'a', levels)).toBe('b')
  })

  it('goes back to the last level played once every level has a star, so PLAY and the worlds\' focus agree (#818)', () => {
    const allStars = starred(all.map((l) => l.id), 3)
    expect(next(allStars, 'level4')).toBe('level4')
    expect(next(allStars, null)).toBe('level1')
    expect(next(allStars, 'gone')).toBe('level1')
  })

  it('never lands on a locked level', () => {
    const locked = buildLevelCards(levels, { a: entry('a', 1, 1), b: entry('b', 1, 1) }, (id) => id !== 'c', {})
    expect(locked[nextLevelIndex(locked, 'c')].id).toBe('a')
  })
})

describe('navigateCards', () => {
  const rect = (x: number, y: number): CardRect => ({ x, y, width: 100, height: 120 })
  const wrapped = [rect(0, 0), rect(110, 0), rect(220, 0), rect(55, 130), rect(165, 130)]
  const column = [rect(0, 0), rect(0, 130), rect(0, 260)]

  it('steps left / right in reading order and stops at the ends', () => {
    expect(navigateCards(wrapped, 0, 'ArrowLeft')).toBe(0)
    expect(navigateCards(wrapped, 2, 'ArrowRight')).toBe(3)
    expect(navigateCards(wrapped, 4, 'ArrowRight')).toBe(4)
    expect(navigateCards(wrapped, 3, 'Home')).toBe(0)
    expect(navigateCards(wrapped, 0, 'End')).toBe(4)
  })

  it('moves up / down to the nearest card in the adjacent row of a wrapped grid or a phone column', () => {
    expect(navigateCards(wrapped, 0, 'ArrowDown')).toBe(3)
    expect(navigateCards(wrapped, 2, 'ArrowDown')).toBe(4)
    expect(navigateCards(wrapped, 4, 'ArrowUp')).toBe(1)
    expect(navigateCards(wrapped, 1, 'ArrowUp')).toBe(1)
    expect(navigateCards(column, 0, 'ArrowDown')).toBe(1)
    expect(navigateCards(column, 2, 'ArrowUp')).toBe(1)
  })

  const wall = [rect(0, 0), rect(110, 0), rect(0, 130), rect(110, 130), rect(220, 0), { x: 330, y: 0, width: 80, height: 140 }, { x: 330, y: 150, width: 80, height: 110 }]
  const wallKey = (from: number, key: Parameters<typeof navigateCards>[2]) => navigateCards(wall, from, key)

  it('steps along two rows of worlds through the booth column at their right end, as the wall is drawn (#1191)', () => {
    expect([0, 1, 4, 5, 2, 3, 6].map((i) => wallKey(i, 'ArrowRight'))).toEqual([1, 4, 5, 2, 3, 6, 6])
    expect([6, 3, 2, 5, 4, 1, 0].map((i) => wallKey(i, 'ArrowLeft'))).toEqual([3, 2, 5, 4, 1, 0, 0])
    expect(wallKey(5, 'ArrowDown')).toBe(6)
    expect(wallKey(6, 'ArrowUp')).toBe(5)
    expect(wallKey(4, 'ArrowDown')).toBe(3)
  })

  it('steps from a long Daily ticket to Boss Rush, not past it, when the row below starts beside it (#2800)', () => {
    const long = [{ x: 0, y: 0, width: 100, height: 230 }, { x: 110, y: 0, width: 80, height: 255 }, { x: 110, y: 265, width: 80, height: 140 }, { x: 0, y: 290, width: 100, height: 255 }]
    expect([0, 1, 2].map((i) => navigateCards(long, i, 'ArrowRight'))).toEqual([1, 2, 3])
  })

  it('stays put on a single row', () => {
    const row = [rect(0, 0), rect(110, 0)]
    expect(navigateCards(row, 0, 'ArrowDown')).toBe(0)
    expect(navigateCards([], 0, 'ArrowRight')).toBe(0)
  })
})

describe('buildRushCard', () => {
  const NEVER_OPENED = { unlocked: false, best: null }
  const all = getAllLevels()
  const bossLevels = all.filter((l) => l.boss)

  it('wears the last boss level\'s biome and opens at a star everywhere', () => {
    const open = buildRushCard(all, () => 1, NEVER_OPENED)
    expect(open).toMatchObject({ biome: bossLevels[bossLevels.length - 1].biome, bosses: bossLevels.length, unlocked: true, best: null })
    expect(buildRushCard(all, (id) => (id === all[0].id ? 0 : 3), NEVER_OPENED).unlocked).toBe(false)
  })

  it('stays open once opened when a new level has no stars yet, and shows only a best set on these stages (#1221)', () => {
    const newLevel = (id: string) => (id === all[all.length - 1].id ? 0 : 3)
    const key = rushKey(rushStages(all))
    expect(buildRushCard(all, newLevel, { unlocked: true, best: { seconds: 80, stages: key } })).toMatchObject({ unlocked: true, best: 80 })
    expect(buildRushCard(all, newLevel, { unlocked: true, best: { seconds: 80, stages: `${key},more` } }).best).toBe(null)
  })

  it('stays locked with no boss level', () => {
    const noBoss = [{ id: 'a', name: 'A', description: '', biome: 'ocean' as const, nextLevel: null }]
    expect(buildRushCard(noBoss, () => 3, { unlocked: true, best: null })).toMatchObject({ bosses: 0, unlocked: false })
  })
})

describe("the locked modes' line (#2356)", () => {
  const all = getAllLevels()
  const done = (n: number, stars: number) => (id: string) => (all.findIndex((l) => l.id === id) < n ? stars : 0)
  const rush = (stars: (id: string) => number) => buildRushCard(all, stars, { unlocked: false, best: null })
  const tour = (stars: (id: string) => number) => buildTourCard(all, stars, { unlocked: false, best: null })

  it('counts the rides left and names the last one', () => {
    expect(rush(done(all.length - 3, 1)).opens).toBe('Opens with a star on 3 more rides')
    expect(rush(done(all.length - 1, 1)).opens).toBe(`Opens with a star on ${all[all.length - 1].name}`)
    expect(tour(done(all.length - 3, 2)).opens).toBe('Opens with 2 stars on 3 more rides')
  })

  it('a star everywhere opens the rush and leaves the tour counting; two open both', () => {
    expect([rush(() => 1).unlocked, tour(() => 1).unlocked]).toEqual([true, false])
    expect(tour(() => 1).opens).toBe(`Opens with 2 stars on ${all.length} more rides`)
    expect([rush(() => 2).unlocked, tour(() => 2).unlocked]).toEqual([true, true])
  })
})

describe('buildDailyCard', () => {
  const all = getAllLevels()
  const now = new Date('2026-10-31T15:00:00Z')

  it("shows today's level, today's best and a live streak", () => {
    const card = buildDailyCard(now, all, { '2026-10-31': entry('level1', 1234, 2) }, { count: 3, lastKey: '2026-10-30' }, EMPTY_CARD)
    expect(card).toMatchObject({ dateKey: '2026-10-31', levelId: dailyLevel('2026-10-31'), bestScore: 1234, streak: 3 })
    expect(card.levelName).toBe(all.find((l) => l.id === card.levelId)!.name)
  })

  it("names and themes a late world on its day, whatever the campaign has unlocked (#2125)", () => {
    const last = all[all.length - 1]
    const card = buildDailyCard(new Date('2027-01-10T08:00:00Z'), all, {}, { count: 0, lastKey: null }, EMPTY_CARD)
    expect(card).toMatchObject({ levelId: last.id, levelName: last.name, biome: last.biome })
  })

  it("prints its longest line on the day the smoke holds the board wall to (LONGEST_DAILY in e2e/steps/menus.mjs, #2800)", () => {
    const names = all.map((l) => l.name.length)
    const lines = DAILY_RULES.map((r) => r.line.length)
    const card = buildDailyCard(new Date('2027-01-07T12:00:00Z'), all, {}, { count: 0, lastKey: null }, EMPTY_CARD)
    expect(card.levelName).toHaveLength(Math.max(...names))
    expect(card.rule).toHaveLength(Math.max(...lines))
  })

  it("prints the day's house rule from 2027 on (#2417)", () => {
    const rule = (day: string) => buildDailyCard(new Date(`${day}T08:00:00Z`), all, {}, { count: 0, lastKey: null }, EMPTY_CARD).rule
    expect(rule('2026-12-31')).toBeNull()
    expect(rule('2027-01-01')).toBe('the whole ride by night')
  })

  it('reads 0 for a best from another day and for a broken streak', () => {
    const card = buildDailyCard(now, all, { '2026-10-30': entry('level1', 99, 1) }, { count: 5, lastKey: '2026-10-28' }, EMPTY_CARD)
    expect(card.bestScore).toBe(0)
    expect(card.streak).toBe(0)
  })

  it("stamps each day of the week in its own world, and keeps a full week's gold stamp (#2625)", () => {
    const card = buildDailyCard(new Date('2027-01-05T08:00:00Z'), all, {}, { count: 0, lastKey: null }, { days: ['2027-01-04'], best: 7 })
    expect(card.week.map((b) => b.biome)).toEqual(card.week.map((b) => all.find((l) => l.id === dailyLevel(b.key))!.biome))
    expect(card.week[0]).toMatchObject({ key: '2027-01-04', state: 'stamped' })
    expect(card.gold).toBe(true)
  })
})

describe('the board wall at ten worlds (#1191)', () => {
  it('splits the worlds into two even rows of at most five', () => {
    expect([1, 8, 9, 10, 12].map(wallColumns)).toEqual([1, 4, 5, 5, 5])
  })

  it('boards up stand-in worlds past the last, each opened by the one before', () => {
    const wall = withPreviewWorlds(levels, 2)
    expect(wall.map((l) => [l.id, l.name, l.nextLevel])).toEqual([
      ['a', 'Alpha', 'b'],
      ['b', 'Bravo', 'c'],
      ['c', 'Charlie', 'preview1'],
      ['preview1', 'World 4', 'preview2'],
      ['preview2', 'World 5', null],
    ])
    const cards = buildLevelCards(wall, { c: entry('c', 10, 1) }, (id) => levels.some((l) => l.id === id), {})
    expect(cards.slice(3).map((c) => [c.unlocked, c.unlockedBy])).toEqual([[false, 'Charlie'], [false, 'World 4']])
    expect(withPreviewWorlds(levels, 0)).toEqual(levels)
  })
})

describe('worldStill', () => {
  it.each([...getAllLevels().map((l) => l.id), 'rush', 'tour'])('%s has its picture in public/ (missing? `npm run build && npm run stills -- --only <id>`)', (id) => {
    const file = `public${worldStill(id)}`
    expect(existsSync(file)).toBe(true)
    expect(statSync(file).size).toBeLessThanOrEqual(32 * 1024)
  })

  it("keeps the worlds' pictures together under 200 KB", () => {
    const bytes = getAllLevels().reduce((sum, l) => sum + statSync(`public${worldStill(l.id)}`).size, 0)
    expect(bytes).toBeLessThan(200 * 1024)
  })
})

describe("a boarded world's peek (#2364)", () => {
  const css = readFileSync('src/ui/screens/LevelSelectScreen.css', 'utf8')
  const boarded = getAllLevels().flatMap((l) => (l.nextLevel ? [l.nextLevel] : []))

  it.each(boarded)('%s has its own drawing between the planks', (id) => {
    expect(css).toContain(`.level-card[data-level="${id}"] { --peek: url('./peeks/${id}.svg'); }`)
    expect(existsSync(`src/ui/screens/peeks/${id}.svg`)).toBe(true)
  })
})

describe("the worlds' lines (#2364)", () => {
  it.each(getAllLevels().map((l) => [l.id, l.description]))('%s: "%s" fits its board and is read as one sentence', (_id, line) => {
    expect(line.length).toBeLessThanOrEqual(45)
    expect(line).not.toMatch(/[.!]$/) // the card's label adds the full stop
  })
})
