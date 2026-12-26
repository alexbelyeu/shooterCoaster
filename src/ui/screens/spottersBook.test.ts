import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { spotsIn } from '@/levels/spotted'
import { bookSpread, FINDS } from './spottersBook'

const levels = getAllLevels()
const art = [...readFileSync('src/ui/screens/spottersBook.svg', 'utf8').matchAll(/<symbol id="([\w-]+)"/g)].map((m) => m[1])

describe('bookSpread', () => {
  it.each(levels)('names, draws and hints at everything $id hides', (level) => {
    expect(Object.keys(FINDS[level.id])).toEqual(spotsIn(level).filter((spot) => spot !== 'hiddenGold'))
    const empty = bookSpread(level)
    const full = bookSpread(level, spotsIn(level))
    expect(empty.every((e) => !e.found) && full.every((e) => e.found)).toBe(true)
    for (const e of [...empty, ...full]) expect(art).toContain(e.art)
    empty.forEach((e, i) => {
      expect(e.line.length).toBeLessThan(80)
      if (e.spot !== 'hiddenGold') expect(`${e.name} ${e.line}`).not.toContain(full[i].name)
      expect(e.line).not.toContain('undefined')
    })
  })

  it('fills the place of what is saved, and no other', () => {
    expect(bookSpread(levels[0], ['nightSight', 'someMedal']).filter((e) => e.found).map((e) => e.name)).toEqual(["The Fair's Fireworks"])
  })

  it('has no drawing the book never shows', () => {
    const shown = levels.flatMap((l) => [...bookSpread(l), ...bookSpread(l, spotsIn(l))].map((e) => e.art))
    expect(art.filter((id) => !shown.includes(id))).toEqual([])
  })
})
