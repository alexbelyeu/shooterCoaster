import { createHash } from 'node:crypto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { turnedRide } from '@/levels/environments/nightPreset'
import { WEAPONS, activeWeapon } from '@/combat/weapons/weaponTypes'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import { applyHit, createBossState, exposedWeakPoints, hitScore, isDefeated } from '@/entities/bosses/bossModel'
import { ENEMY_SILHOUETTE, projectedPx, smallShare } from '@/entities/enemies/enemyReadability'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { calledRule, houseRule, medalRun, ruleKey, runBest, useGameStore } from '@/store/useGameStore'
import { checkSubmission } from '../../api/_lib/rules'
import { dayLevel } from '../../api/_lib/daily'
import { buildDailyCard } from '@/ui/screens/dailyCard'
import { EMPTY_CARD, dailyLevel, dailySeed } from './daily'
import { DAILY_RULES, DARE_RULES, RULES_FROM, dailyMode, dailyRule, ruleAllowed } from './dailyRules'
import { getAllLevels, getLevelConfig } from './LevelRegistry'
import { SCORE_VALUES } from './scoring'

// zustand's persist wants window.localStorage; a bare in-memory one is enough here.
vi.hoisted(() => {
  const data = new Map<string, string>()
  ;(globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  }
})

const store = () => useGameStore.getState()
const days = Array.from({ length: 400 }, (_, i) => new Date(Date.parse(RULES_FROM) + i * 86_400_000).toISOString().slice(0, 10))
const rules = days.map((d) => dailyRule(d)!)

describe("the day's house rule (#2417)", () => {
  it('is none before the start date', () => {
    for (const day of ['2026-10-31', '2026-12-23', '2026-12-31']) expect(dailyRule(day), day).toBeUndefined()
  })

  it('stays what the first days had', () => {
    expect(rules.slice(0, 14).map((r) => r.id)).toEqual([
      'night', 'piercing', 'showstopper', 'rapid', 'piercing', 'night', 'showstopper', 'rapid', 'piercing', 'spread', 'night', 'rapid', 'spread', 'showstopper',
    ])
  })

  it('is what every day of 2027 had before the dares came (#2566)', () => {
    const year = days.slice(0, 365).map((_, i) => rules[i].id)
    expect(days[364]).toBe('2027-12-31')
    expect(createHash('sha256').update(year.join()).digest('hex').slice(0, 16)).toBe('b0a4ef9cde8f9f15')
  })

  it('never comes twice in a row, and every rule gets its share of days', () => {
    for (let i = 1; i < rules.length; i++) expect(rules[i], days[i]).not.toBe(rules[i - 1])
    for (const rule of DAILY_RULES) expect(rules.filter((r) => r === rule).length, rule.id).toBeGreaterThan(400 / DAILY_RULES.length / 2)
  })

  it('is allowed on the world it falls on, the night only where there is a Night Ride', () => {
    days.forEach((day, i) => {
      const level = getLevelConfig(dailyLevel(day))!
      if (rules[i].levels) expect(rules[i].levels, day).toContain(level.id)
      if (rules[i].variant === 'night') expect(turnedRide(level.biome)?.to, day).toBe('night')
      expect(dayLevel(day)).toBe(level.id)
    })
  })
})

describe('a run under a house rule', () => {
  const ruled = (id: string) => ({ mode: 'daily', dateKey: RULES_FROM, rule: DAILY_RULES.find((r) => r.id === id) }) as const
  beforeEach(() => store().startRun('level1'))

  it('holds its gun from GO to the end, through a restart, and hands it back for the next campaign run', () => {
    for (const id of ['spread', 'rapid', 'piercing'] as const) {
      store().startRun('level1', { mode: ruled(id) })
      expect(activeWeapon(store().weapon, 1e6)).toBe(WEAPONS[id])
      store().restartRun('results')
      expect(activeWeapon(store().weapon, 1e6)).toBe(WEAPONS[id])
    }
    store().startRun('level1')
    expect(activeWeapon(store().weapon, 0)).toBe(WEAPONS.blaster)
  })

  it('loads a Showstopper every 25 links, and every 50 on any other run', () => {
    const loads = () =>
      Array.from({ length: 130 }, (_, i) => {
        useGameStore.setState({ showstopper: false })
        store().registerKill()
        return store().showstopper ? i + 1 : 0
      }).filter(Boolean)
    store().startRun('level1', { mode: ruled('showstopper') })
    expect(loads()).toEqual([25, 50, 75, 100, 125])
    store().startRun('level1')
    expect(loads()).toEqual([25, 75, 125])
  })

  it('rides by night, and the next daily by day', () => {
    store().startRun('level1', { mode: ruled('night') })
    expect(store().runVariant).toBe('night')
    store().restartRun('results')
    expect(store().runVariant).toBe('night')
    store().startRun('level1', { mode: ruled('spread') })
    expect(store().runVariant).toBe('day')
  })

  it.each(DAILY_RULES.map((r) => [r.id, r] as const))('stays inside the server limits with every kill at the top multiplier: %s', (_, rule) => {
    const top = COMBO_TIERS[TOP_TIER].multiplier
    for (const level of getAllLevels()) {
      if (rule.levels && !rule.levels.includes(level.id)) continue
      store().startRun(level.id, { mode: { mode: 'daily', dateKey: RULES_FROM, rule } })
      // The chain is already at its longest, so each kill pays the most the store ever does.
      useGameStore.setState({ combo: { count: 999, multiplier: top, lastKillTime: 0 } })
      const kill = (points: number) => {
        store().registerKill()
        store().addScore(points)
      }
      for (const wave of level.enemies) for (let i = 0; i < wave.count; i++) kill(SCORE_VALUES[wave.type])
      let bossPoints = 0
      if (level.boss) {
        let boss = createBossState(BOSS_SPECS[level.boss.type])
        for (let hits = 0; !isDefeated(boss) && hits < 999; hits++) {
          const part = exposedWeakPoints(boss)[0]
          const after = applyHit(boss, part.id)
          bossPoints += hitScore(boss, after, part.id)
          boss = after
        }
        expect(isDefeated(boss)).toBe(true)
      }
      const kills = store().kills + (level.boss ? BOSS_SPECS[level.boss.type].weakPoints.length : 0)
      const score = store().score + bossPoints * top
      expect(checkSubmission({ level: level.id, initials: 'AAA', score, seed: 1, kills, accuracy: 1, version: 'dev' }), level.id).toMatchObject({ ok: true })
    }
  })
})

describe('dailyMode', () => {
  it('starts the day with its rule', () => {
    expect(dailyMode('2027-01-05')).toEqual({ mode: 'daily', dateKey: '2027-01-05', rule: dailyRule('2027-01-05') })
    expect(dailyMode('2026-12-31')).toMatchObject({ mode: 'daily', rule: undefined })
  })
})

describe("January's first ten days (#2618)", () => {
  it.each([
    ['2027-01-01', 'Theme Park', 'the whole ride by night', 'night'],
    ['2027-01-02', 'Desert', 'the Piercing gun all the way', 'day'],
    ['2027-01-03', 'Ocean', 'a Showstopper every 25 in a row', 'day'],
    ['2027-01-04', 'Antarctica', 'the Rapid gun all the way', 'day'],
    ['2027-01-05', 'Inferno', 'the Piercing gun all the way', 'day'],
    ['2027-01-06', 'Climbing Gym', 'the whole ride by night', 'night'],
    ['2027-01-07', 'Neon Metropolis', 'a Showstopper every 25 in a row', 'day'],
    ['2027-01-08', 'Jungle Ruins', 'the Rapid gun all the way', 'day'],
    ['2027-01-09', 'Sky Harbour', 'the Piercing gun all the way', 'day'],
    ['2027-01-10', 'Haunted Mine', 'the Spread gun all the way', 'day'],
  ])('%s: the ticket, the start and the results name %s, %s', (day, name, line, variant) => {
    const ticket = buildDailyCard(new Date(`${day}T12:00:00Z`), getAllLevels(), {}, { count: 0, lastKey: null }, EMPTY_CARD)
    expect(ticket).toMatchObject({ dateKey: day, levelName: name, rule: line })
    // What the ticket starts; the intro, the countdown and the results all read the run's own rule.
    store().startRun(dailyLevel(day), { mode: dailyMode(day) })
    const { runMode, runVariant, runSeed, currentLevel } = store()
    expect(getLevelConfig(currentLevel!)?.name).toBe(name)
    expect(houseRule(runMode)?.line).toBe(line)
    expect({ runVariant, runSeed }).toEqual({ runVariant: variant, runSeed: dailySeed(day) })
  })
})

describe('a campaign ride under a called house rule (#2516)', () => {
  const campaign = () => {
    const { savedScores, savedMedals, leaderboards, savedDaily, dailyStreak, bossRushUnlocked, grandTourUnlocked } = store()
    return structuredClone({ savedScores, savedMedals, leaderboards, savedDaily, dailyStreak, bossRushUnlocked, grandTourUnlocked })
  }
  const rides = [...DAILY_RULES, ...DARE_RULES].flatMap((rule) => getAllLevels().filter((l) => ruleAllowed(rule, l.id)).map((l) => [rule.id, l.id, rule] as const))

  it.each(rides)('%s on %s rides as the daily does, through a restart, and Next drops it', (_, level, rule) => {
    const ridden = () => {
      const { runVariant, weapon } = store()
      return { runVariant, weapon, rule: houseRule(store().runMode) }
    }
    store().startRun(level, { mode: { mode: 'daily', dateKey: RULES_FROM, rule } })
    const daily = ridden()
    store().startRun(level, { mode: { mode: 'campaign', rule } })
    expect(ridden()).toEqual(daily)
    store().restartRun('results')
    expect(ridden()).toEqual(daily)
    store().startRun('level2', { from: 'results' })
    expect(ridden()).toMatchObject({ runVariant: 'day', rule: undefined })
    expect(calledRule(store().runMode)).toBeUndefined()
  })

  it('keeps its own best and leaves the campaign, its unlocks and the medals alone', () => {
    const entry = (score: number, stars: number) => ({ level: 'level1', score, maxScore: 1, stars, timestamp: 0 })
    const [first, second] = DAILY_RULES
    store().startRun('level1')
    store().saveRunResult(entry(500, 1))
    const before = campaign()
    store().startRun('level1', { mode: { mode: 'campaign', rule: first } })
    expect(runBest(store())).toBeUndefined()
    expect(medalRun(store())).toBeNull()
    store().saveRunResult(entry(9000, 3))
    store().saveRunResult(entry(100, 0))
    expect(runBest(store())).toMatchObject({ level: 'level1', score: 9000, stars: 3 })
    expect(Object.keys(store().savedRuleScores)).toEqual([ruleKey('level1', first)])
    store().startRun('level1', { mode: { mode: 'campaign', rule: second } })
    expect(runBest(store())).toBeUndefined()
    expect(campaign()).toEqual(before)
    store().startRun('level1')
    expect(runBest(store())).toMatchObject({ score: 500 })
  })
})

describe('Small Game (#2566)', () => {
  const { scale, pay } = DARE_RULES.find((r) => r.id === 'smallGame')!.smallGame!

  it('pays double for enemies at 60% of their size', () => {
    expect([scale, pay]).toEqual([0.6, 2])
    for (const level of getAllLevels()) for (const { type } of level.enemies) expect(smallShare(type, 1, scale, 100, 1), type).toBe(0.6)
  })

  it('draws none under 14 px on a phone where it reads at full size, and none over full size', () => {
    let speck = Infinity
    let biggest = 0
    for (const type of new Set(getAllLevels().flatMap((l) => l.enemies.map((w) => w.type))))
      for (const own of [1, 0.55])
        for (const fov of [60, 75, 100])
          for (let distance = 50; distance < 3000; distance += 50) {
            const share = smallShare(type, own, scale, distance, 1 / Math.tan((fov * Math.PI) / 360))
            const full = projectedPx(ENEMY_SILHOUETTE[type] * own, distance, 844, fov)
            biggest = Math.max(biggest, share)
            speck = Math.min(speck, (full * share) / Math.min(14, full))
          }
    expect(biggest).toBe(1)
    expect(speck).toBeGreaterThanOrEqual(1)
  })
})
