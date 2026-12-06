import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getAllLevels } from '../src/levels/LevelRegistry'
import {
  BASELINE,
  DOC,
  collisions,
  compareOwnToBaseline,
  compareToBaseline,
  parseVariety,
  plannedCollisions,
  shrinkBaseline,
  unknownTerms,
  withoutOwnBehaviour,
  // @ts-expect-error plain .mjs tooling module, no types
} from './levelVariety.mjs'

const doc = readFileSync(DOC, 'utf8')
const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))

/**
 * The doc with `level`'s cell in `column` (by its index among the table's columns, the level first) replaced, in the
 * shipped table or (`planned`) the Planned one below it.
 */
function withCell(md: string, level: string, column: number, value: string, planned = false): string {
  let seen = 0
  return md
    .split('\n')
    .map((line) => {
      if (!line.startsWith(`| \`${level}\``) || seen++ !== (planned ? 1 : 0)) return line
      const cells = line.split('|')
      cells[column + 1] = ` ${value} `
      return cells.join('|')
    })
    .join('\n')
}

const ENEMIES = 2
const BOSS = 3
const PLANNED_BOSS = 1
const PLANNED_SPECIAL = 2

describe('levelVariety: docs/LEVEL-KIT.md "Variety table"', () => {
  const variety = parseVariety(doc)

  it('has one row for every level, in the registry order', () => {
    expect(variety.rows.map((r: { level: string }) => r.level)).toEqual(getAllLevels().map((l) => l.id))
    expect(variety.planned.map((r: { level: string }) => r.level)).toEqual(getAllLevels().map((l) => l.id))
  })

  it('plans no idea another level has, planned or shipped (#1360)', () => {
    expect(plannedCollisions(variety.rows, variety.planned)).toEqual([])
    const twin = parseVariety(withCell(doc, 'level4', PLANNED_BOSS, 'stops-the-car', true))
    expect(plannedCollisions(twin.rows, twin.planned)).toEqual(['Boss mechanic: `stops-the-car` (level4, level6)'])
    const shipped = parseVariety(withCell(doc, 'level9', PLANNED_SPECIAL, 'route-choice', true))
    expect(plannedCollisions(shipped.rows, shipped.planned)).toEqual(['Special mechanic: `route-choice` (level6, level9)'])
    expect(unknownTerms(parseVariety(withCell(doc, 'level3', PLANNED_SPECIAL, 'live-water', true)))).toEqual([
      'level3 Special mechanic: `live-water`',
    ])
  })

  it('writes every cell in the vocabulary above the table', () => {
    expect(unknownTerms(variety)).toEqual([])
  })

  it('adds no shared boss mechanic, special mechanic or mid-run event to the baseline, which only shrinks', () => {
    // A failure here: change one of the two levels (#1347), or, when a collision is gone, `node scripts/levelVariety.mjs --update`.
    expect(compareToBaseline(collisions(variety.rows), baseline)).toEqual({ added: [], stale: [] })
  })

  it('fails a level that takes another level\'s boss mechanic', () => {
    const copied = parseVariety(withCell(doc, 'level7', BOSS, 'keeps-pace, snake-swarm'))
    expect(compareToBaseline(collisions(copied.rows), baseline).added).toEqual(['Boss mechanic: `snake-swarm` (level6, level7)'])
    // A level joining a collision the baseline already has is new too.
    const joined = parseVariety(withCell(doc, 'level6', BOSS, 'open-on-strike, slam'))
    expect(compareToBaseline(collisions(joined.rows), baseline).added).toEqual(['Boss mechanic: `slam` (level3, level6, level8)'])
  })

  it('fails a stale baseline and shrinks it, never growing it', () => {
    const fixed = parseVariety(withCell(doc, 'level8', BOSS, 'throws-projectiles'))
    const found = collisions(fixed.rows)
    expect(compareToBaseline(found, baseline).stale).toEqual(['Boss mechanic: `slam` (baseline level3, level8, now none)'])
    const shrunk = shrinkBaseline(found, baseline)
    expect(shrunk['Boss mechanic'].slam).toBeUndefined()
    expect(compareToBaseline(found, shrunk)).toEqual({ added: [], stale: [] })
    expect(shrinkBaseline(collisions(parseVariety(withCell(doc, 'level7', BOSS, 'snake-swarm')).rows), baseline)['Boss mechanic']['snake-swarm']).toBeUndefined()
  })

  it('never counts `none` as shared, and flags a term outside the vocabulary', () => {
    expect(collisions(variety.rows)['Mid-run event']).toBeUndefined()
    expect(unknownTerms(parseVariety(withCell(doc, 'level1', BOSS, 'blimp-thing')))).toEqual(['level1 Boss mechanic: `blimp-thing`'])
  })

  it('gives every level an enemy behaviour no other level has, bar the baseline, which only shrinks (#1607)', () => {
    // A failure here: give the level a behaviour of its own, or, once it has one, `node scripts/levelVariety.mjs --update`.
    expect(compareOwnToBaseline(withoutOwnBehaviour(variety.rows), baseline)).toEqual({ added: [], stale: [] })
  })

  it('counts a term unique to one level as its own, never a formation or `none`', () => {
    const row = (level: string, enemies: string[]) => ({ level, 'Enemy behaviours': enemies })
    const fixture = [
      row('level1', ['floats', 'formation-v']), // passes: floats is its alone
      row('level2', ['soars', 'formation-ring']), // fails: soars is level3's too
      row('level3', ['soars', 'formation-spiral']), // fails, and its formation-spiral, unique, doesn't count
      row('level4', ['none']),
    ]
    const noOwn = withoutOwnBehaviour(fixture)
    expect(noOwn).toEqual(['level2', 'level3', 'level4'])
    const listed = { 'Enemy behaviours: no own': ['level2', 'level4'] }
    expect(compareOwnToBaseline(noOwn, listed)).toEqual({ added: ['Enemy behaviours: no own: level3'], stale: [] })
    expect(compareOwnToBaseline(['level2'], listed).stale).toEqual(['Enemy behaviours: no own: level4 (now owns one)'])
    // --update drops a level that now owns one and never adds a level the baseline doesn't list.
    expect(shrinkBaseline({}, listed, ['level2', 'level3'])).toEqual({ 'Enemy behaviours: no own': ['level2'] })
  })

  it('fails a level that loses its only own behaviour to another level', () => {
    const copied = parseVariety(withCell(doc, 'level9', ENEMIES, 'dodges, flutters, startles-roost, formation-v'))
    expect(compareOwnToBaseline(withoutOwnBehaviour(copied.rows), baseline).added).toEqual(['Enemy behaviours: no own: level10'])
  })
})
