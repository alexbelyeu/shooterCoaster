import { describe, expect, it } from 'vitest'
import { compile } from '@/audio/scrim/score'
import { describePair, fingerprint, pairKey, pairs, twins } from '@/audio/scrim/variety'
import { SCORES, THEME_OPTIONS, loadThemes } from './index'
import baselineJson from './variety.baseline.json'
import { addWorldScores } from './table'
import { varietyIds } from './varietyIds'

const baseline: { twins: string[] } = baselineJson

/** The level scores a world carries (`World.scores`, #1682), which `loadWorld` adds to `SCORES` in the game. */
const WORLD_SCORES = import.meta.glob<Readonly<Record<string, string>>>('../../levels/environments/biomes/*/scores.ts', { eager: true, import: 'scores' })
Object.values(WORLD_SCORES).forEach(addWorldScores)
await loadThemes(THEME_OPTIONS)

/**
 * The score variety gate (#1434, steering #1430): no level score, the title or a theme option may be another world's
 * twin. Today's twins are in `variety.baseline.json`, which may only shrink.
 */
describe('score variety', () => {
  const prints = Object.fromEntries(varietyIds(Object.keys(SCORES)).map((id) => [id, fingerprint(compile(SCORES[id]))]))
  const found = twins(pairs(prints))

  it('no new twins', () => {
    const known = new Set<string>(baseline.twins)
    const fresh = found.filter((p) => !known.has(pairKey(p.a, p.b))).map(describePair)
    expect(fresh, 'these scores are twins: give each its own world (docs/audio/SOUND-BIBLE.md), never add them to the baseline').toEqual([])
  })

  it('the baseline lists only pairs that are still twins (remove a pair once it is distinct)', () => {
    const now = new Set(found.map((p) => pairKey(p.a, p.b)))
    expect((baseline.twins as string[]).filter((key) => !now.has(key))).toEqual([])
    expect(baseline.twins).toEqual([...baseline.twins].sort())
  })
})
