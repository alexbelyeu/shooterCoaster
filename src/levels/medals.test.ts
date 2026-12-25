import { describe, expect, it } from 'vitest'
import { getAllLevels } from './LevelRegistry'
import { RUN_SECONDS } from './pacing'
import { shippedLevel } from './shippedLevels'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import type { LevelConfig } from '@/types/level'
import { buildLevelCards } from '@/ui/screens/levelSelectModel'
import { blindCount } from './scoring'
import { sanitizeSavedMedals } from './savedMedals'
import {
  HIDDEN_GOLD_ID,
  LEVEL_MEDALS,
  featMet,
  levelMedals,
  medalsWon,
  type Medal,
  type MedalRun,
} from './medals'

const NO_RUN: MedalRun = {
  shotsFired: 0,
  hits: 0,
  bestCombo: 0,
  bystandersHit: 0,
  route: 'easy',
  frenzyShots: 0,
  frenzyHits: 0,
  bossSeconds: null,
  feats: [],
}

const killable = (level: LevelConfig) => level.enemies.reduce((n, w) => n + w.count, 0)

const once = (has: unknown) => (has ? 1 : 0)
/** How often a level can send each set piece's word. */
const SET_PIECES: Record<string, (level: LevelConfig) => number> = {
  goldenBalloon: (l) => l.goldenBalloons ?? 0,
  goldenTarget: (l) => once(shippedLevel(l.id).goldenTarget),
  'Let There Be Light!': (l) => once(l.enemies.some((w) => w.darkFloor)),
  'Whale Freed!': (l) => once(l.mechanics?.whaleRescue),
  mammoth: (l) => once(l.mechanics?.mammoth),
  'Uncorked!': (l) => once(l.mechanics?.volcanoPlug),
  'Caught!': (l) => once(l.biome === 'gym'),
  'Blind!': (l) => l.enemies.reduce((n, w) => n + blindCount(w), 0),
  'The Falls Run Dry!': (l) => once(l.mechanics?.sluice),
  'Cargo Away!': (l) => once(l.mechanics?.moorings),
  'The Geode Sings!': (l) => once(l.mechanics?.singingGeode),
}

/** A synthetic 60 s run that does exactly what the medal asks, within what the level offers; throws when it can't. */
function runFor(level: LevelConfig, { feat }: Medal): MedalRun {
  switch (feat.kind) {
    case 'setPiece': {
      const most = SET_PIECES[feat.word]?.(level) ?? 0
      if (feat.count > most) throw new Error(`${level.id} sends '${feat.word}' at most ${most} times`)
      return { ...NO_RUN, feats: Array<string>(feat.count).fill(feat.word) }
    }
    case 'boss': {
      if (!level.boss) throw new Error(`${level.id} has no boss`)
      const left = RUN_SECONDS - level.boss.at
      if (feat.seconds >= left) throw new Error(`${level.id}'s boss arrives with ${left} s to go, under the medal's ${feat.seconds} s`)
      return { ...NO_RUN, bossSeconds: feat.seconds }
    }
    case 'combo':
      if (feat.count > killable(level)) throw new Error(`${level.id} has fewer than ${feat.count} enemies`)
      return { ...NO_RUN, bestCombo: feat.count }
    case 'frenzyClean': {
      const frenzyAt = COMBO_TIERS[TOP_TIER].minCount
      if (frenzyAt > killable(level)) throw new Error(`${level.id} can't reach a Frenzy`)
      return { ...NO_RUN, bestCombo: frenzyAt + 1, shotsFired: frenzyAt + 1, hits: frenzyAt + 1, frenzyShots: 1, frenzyHits: 1 }
    }
    case 'accuracy': {
      const hits = Math.ceil((feat.minShots * feat.percent) / 100)
      if (hits > killable(level)) throw new Error(`${level.id} has too few enemies for ${hits} hits`)
      return { ...NO_RUN, shotsFired: feat.minShots, hits }
    }
    case 'cleanRoute':
      if (!level.enemies.some((w) => w.route === 'hard')) throw new Error(`${level.id} has no hard route`)
      if (!level.enemies.some((w) => w.bystanders)) throw new Error(`${level.id} has no bystanders to spare`)
      return { ...NO_RUN, route: 'hard' }
  }
}

describe('medals', () => {
  for (const level of getAllLevels()) {
    describe(level.id, () => {
      const medals = LEVEL_MEDALS[level.id]

      it('has four medals with their own ids and names, the last its Hidden Gold', () => {
        expect(medals).toHaveLength(4)
        expect(new Set(medals.map((m) => m.id)).size).toBe(4)
        expect(new Set(medals.map((m) => m.name)).size).toBe(4)
        expect(medals[3]).toMatchObject({ id: 'hiddenGold', name: 'Hidden Gold', feat: { kind: 'setPiece', word: 'goldenTarget' } })
      })

      it('wins each medal with a synthetic 60 s run, and none from an idle one', () => {
        expect(medalsWon(level.id, NO_RUN)).toEqual([])
        for (const m of medals) expect(medalsWon(level.id, runFor(level, m))).toContain(m.id)
      })

      it('hides its golden target after the first 5 s and before the boss is told', () => {
        const { goldenTarget, boss } = shippedLevel(level.id)
        const last = boss ? boss.at - BOSS_SPECS[boss.type].tell.seconds : RUN_SECONDS
        expect(goldenTarget?.at).toBeGreaterThan(5)
        expect(goldenTarget?.at).toBeLessThan(last)
      })
    })
  }

  it('has no medals for an unknown level', () => {
    expect(Object.keys(LEVEL_MEDALS).sort()).toEqual(getAllLevels().map((l) => l.id).sort())
    expect(medalsWon('nowhere', { ...NO_RUN, bestCombo: 99 })).toEqual([])
  })

  it('wins nothing without a run (a daily)', () => {
    expect(medalsWon('level1', null)).toEqual([])
  })

  const all = getAllLevels().flatMap((level) => LEVEL_MEDALS[level.id].map((m) => ({ level, m })))
  const worldFeats = all.filter(({ m }) => m.feat.kind === 'setPiece' && m.id !== HIDDEN_GOLD_ID)

  it('asks each level for its boss and for one set piece no other level has (#2463)', () => {
    expect(worldFeats.map(({ level }) => level.id)).toEqual(getAllLevels().map((l) => l.id))
    expect(new Set(worldFeats.map(({ m }) => m.feat.kind === 'setPiece' && m.feat.word)).size).toBe(getAllLevels().length)
    for (const level of getAllLevels()) expect(LEVEL_MEDALS[level.id].filter((m) => m.feat.kind === 'boss')).toHaveLength(1)
  })

  it('asks for no plain chain under 75, in lines of at most 45 characters', () => {
    for (const { m } of all) {
      if (m.feat.kind === 'combo') expect(m.feat.count).toBeGreaterThanOrEqual(75)
      expect(m.line.length, m.line).toBeLessThanOrEqual(45)
    }
  })

  it("reads each set piece's word as its source sends it, and no wave's banner sends one", () => {
    const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.ts', '!/src/levels/medals.ts'], { query: '?raw', import: 'default', eager: true })
    const code = Object.values(sources).join('\n')
    for (const { level, m } of all) {
      if (m.feat.kind !== 'setPiece') continue
      expect(code, m.name).toContain(`'${m.feat.word}'`)
      expect(level.enemies.map((w) => w.waveLabel)).not.toContain(m.feat.word)
    }
  })

  it('keeps every medal won before #2463 lit, in the slot that replaced its feat', () => {
    const before = {
      level1: ['goldRush', 'blimpBuster', 'hotStreak', 'hiddenGold'],
      level2: ['scorpionWrangler', 'deadEye', 'sandstorm', 'hiddenGold'],
      level3: ['krakenTamer', 'steadyHand', 'tidalChain', 'hiddenGold'],
      level4: ['yetiHunter', 'coldEye', 'avalanche', 'hiddenGold'],
      level5: ['titanBreaker', 'coolHead', 'firestorm', 'hiddenGold'],
      level6: ['cleanClimb', 'snakeCharmer', 'ratRace', 'hiddenGold'],
      level7: ['chopperDown', 'neonEye', 'gridlock', 'hiddenGold'],
      level8: ['birdwatcher', 'stillWater', 'canopyChain', 'hiddenGold'],
      level9: ['kiteCutter', 'lookout', 'fairWinds', 'hiddenGold'],
      level10: ['hotHand', 'sharpEye', 'steadyNerve', 'hiddenGold'],
    }
    const saved = sanitizeSavedMedals(JSON.parse(JSON.stringify(before)))
    const cards = buildLevelCards(getAllLevels(), {}, () => true, {}, saved, levelMedals)
    for (const card of cards.filter((c) => c.id in before)) expect(card.medals.map((m) => m.earned), card.id).toEqual([true, true, true, true])
  })

  it('reads each feat at its edge', () => {
    expect(featMet({ kind: 'boss', seconds: 12 }, { ...NO_RUN, bossSeconds: 12.01 })).toBe(false)
    expect(featMet({ kind: 'boss', seconds: 12 }, { ...NO_RUN, bossSeconds: null })).toBe(false)
    expect(featMet({ kind: 'combo', count: 20 }, { ...NO_RUN, bestCombo: 19 })).toBe(false)
    const drones = { kind: 'setPiece', word: 'Blind!', count: 2 } as const
    expect(featMet(drones, { ...NO_RUN, feats: ['Blind!', 'Quiet!'] })).toBe(false)
    expect(featMet(drones, { ...NO_RUN, feats: ['Blind!', 'Quiet!', 'Blind!'] })).toBe(true)
    expect(featMet({ kind: 'frenzyClean' }, { ...NO_RUN, frenzyShots: 3, frenzyHits: 2 })).toBe(false)
    expect(featMet({ kind: 'frenzyClean' }, NO_RUN)).toBe(false)
    const accuracy = { kind: 'accuracy', percent: 70, minShots: 30 } as const
    expect(featMet(accuracy, { ...NO_RUN, shotsFired: 30, hits: 21 })).toBe(true)
    expect(featMet(accuracy, { ...NO_RUN, shotsFired: 30, hits: 20 })).toBe(false)
    expect(featMet(accuracy, { ...NO_RUN, shotsFired: 10, hits: 10 })).toBe(false)
    expect(featMet({ kind: 'cleanRoute' }, { ...NO_RUN, route: 'hard', bystandersHit: 1 })).toBe(false)
    expect(featMet({ kind: 'cleanRoute' }, { ...NO_RUN, route: 'easy' })).toBe(false)
  })
})
