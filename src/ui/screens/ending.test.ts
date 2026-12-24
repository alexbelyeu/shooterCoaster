import { describe, expect, it } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { endingDue } from '@/levels/endingDue'
import { ENDING_PAGES, endingFigures } from './ending'

const levels = getAllLevels()
const last = levels[levels.length - 1]
const saves = (stars: number, over: Record<string, number> = {}) =>
  Object.fromEntries(levels.map((l) => [l.id, { score: 0, stars: over[l.id] ?? stars }]))
const win = { levelId: last.id, mode: 'campaign', bossBeaten: true } as const

describe('endingDue', () => {
  it('opens on the last boss beaten with a star on every other level', () => {
    expect(endingDue(levels, saves(1), win, false)).toBe(true)
    expect(endingDue(levels, saves(1, { [last.id]: 0 }), win, false)).toBe(true)
  })
  it('opens once, so an old save that never saw it gets it on its next win', () => {
    expect(endingDue(levels, saves(3), win, true)).toBe(false)
    expect(endingDue(levels, saves(3), win, false)).toBe(true)
  })
  it('stays shut with the boss standing, a level short of a star or never ridden', () => {
    expect(endingDue(levels, saves(3), { ...win, bossBeaten: false }, false)).toBe(false)
    expect(endingDue(levels, saves(1, { [levels[3].id]: 0 }), win, false)).toBe(false)
    expect(endingDue(levels, {}, win, false)).toBe(false)
  })
  it('stays shut after another level or a side mode', () => {
    expect(endingDue(levels, saves(3), { ...win, levelId: levels[0].id }, false)).toBe(false)
    for (const mode of ['daily', 'bossRush', 'grandTour'] as const) expect(endingDue(levels, saves(3), { ...win, mode }, false), mode).toBe(false)
  })
})

describe('endingFigures', () => {
  it('counts only what the save holds', () => {
    const some = { [levels[0].id]: { score: 1500, stars: 2 }, [levels[1].id]: { score: 700, stars: 1 } }
    const f = endingFigures(levels, some, { rush: false, tour: false })
    expect(f.worlds.map((w) => [w.id, w.stars, w.best])).toEqual([[levels[0].id, 2, '1,500'], [levels[1].id, 1, '700']])
    expect([f.stars, f.maxStars, f.points]).toEqual([3, levels.length * 3, '2,200'])
    expect(f.left.join(' ')).not.toContain('Boss Rush')
    expect(f.left).toContain(`Two stars on every ride opens the Grand Tour. ${levels.length - 1} rides to go.`)
  })
  it('names the nearest star, and none once they are all won', () => {
    const near = levels[4]
    const scores = Object.fromEntries(levels.map((l) => [l.id, { score: 0, stars: 0 }]))
    scores[near.id] = { score: Math.ceil(near.starThresholds[0] * near.maxScore) - 1, stars: 0 }
    expect(endingFigures(levels, scores, { rush: true, tour: true }).left).toEqual([
      `Your next star is 1 point away, in ${near.name}.`,
      'The Boss Rush is open. Every boss, one after another.',
      'The Grand Tour is open. Every world in one long ride.',
      'Any ride you have finished takes a house rule now. Call it on its board.',
    ])
    const full = Object.fromEntries(levels.map((l) => [l.id, { score: 0, stars: 3 }]))
    expect(endingFigures(levels, full, { rush: true, tour: true }).left).toHaveLength(3)
  })
})

it('runs 15 to 20 seconds', () => {
  const total = ENDING_PAGES.reduce((s, p) => s + p.seconds, 0)
  expect(total).toBeGreaterThanOrEqual(15)
  expect(total).toBeLessThanOrEqual(20)
})
