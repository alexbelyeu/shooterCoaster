import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BOSS_RUSH, GRAND_TOUR, freeFrames, medalRun, nextRunLevel, runBest, rushSeconds, targetsHit, useGameStore } from './useGameStore'
import { useSettingsStore } from './useSettingsStore'
import { rushKey, rushStages } from '@/levels/bossRush'
import { tourKey, tourStages } from '@/levels/grandTour'
import { loadFraction, reportLoad } from '@/core/loadProgress'
import { advanceGameTime, resetGameTime } from '@/core/gameClock'
import { getAllLevels } from '@/levels/LevelRegistry'
import type { RunMode, ScoreEntry } from '@/types/game'
import { dailyLevel, dailySeed } from '@/levels/daily'
import { DAILY_RULES, dailyMode } from '@/levels/dailyRules'
import type { Dare } from '@/levels/dare'
import { nextTurn, roundAgain, type PassRound } from '@/levels/passGun'
import { newRound } from '@/levels/passSetup'
import { campaignScoreLimits } from '@/levels/scoreLimits'
import { buildLevelCards, nextLevelIndex } from '@/ui/screens/levelSelectModel'
import { runLines } from '@/ui/screens/resultsStats'
import { enemyCounts } from '@/entities/spawning/waveSchedule'
import { spot } from '@/combat/spot'
import { addedBy } from '@/levels/scoring'

// Node has no window/localStorage. zustand's persist reads `window.localStorage`
// when the store is created, so install a tiny in-memory Storage on a bare
// `window` object (vi.hoisted runs before the store module is imported). This
// stops a warning on every write and lets us check what gets persisted. It is a
// plain Map, not a DOM.
const memoryStorage = vi.hoisted(() => {
  const data = new Map<string, string>()
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
  ;(globalThis as { window?: unknown }).window = { localStorage: storage }
  return storage
})

const initial = useGameStore.getState()

let now = 0
beforeEach(() => {
  memoryStorage.clear()
  useGameStore.setState(initial, true)
  resetGameTime()
  now = 10_000
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})
afterEach(() => {
  vi.restoreAllMocks()
})

const store = () => useGameStore.getState()

function entry(level: string, score: number, stars: number): ScoreEntry {
  return { level, score, maxScore: 1000, stars, timestamp: 1 }
}

describe('combo', () => {
  it('first kill starts a 1x combo at the combo clock', () => {
    advanceGameTime(10)
    store().registerKill()
    expect(store().combo).toEqual({ count: 1, multiplier: 1, lastKillTime: 10 })
  })

  it('kills inside the window step through the 1x / 2x / 3x / 5x tiers', () => {
    const mults: number[] = []
    for (let i = 0; i < 15; i++) {
      store().registerKill()
      mults.push(store().combo.multiplier)
      advanceGameTime(1.39)
    }
    expect(mults).toEqual([1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 5])
    expect(store().combo.count).toBe(15)
  })

  it("a kill after the tier's combo-clock window starts a new chain", () => {
    store().registerKill()
    advanceGameTime(1.99)
    store().registerKill()
    advanceGameTime(2)
    store().registerKill()
    expect(store().combo.count).toBe(1)
    expect(store().combo.multiplier).toBe(1)
  })

  it('ignores the wall clock (a pause or a slow frame does not break it)', () => {
    store().registerKill()
    now += 60_000
    store().registerKill()
    expect(store().combo.count).toBe(2)
  })

  it('bestCombo tracks the longest streak of the run, not the current one', () => {
    for (let i = 0; i < 4; i++) {
      store().registerKill()
      advanceGameTime(0.1)
    }
    advanceGameTime(3)
    store().registerKill()
    expect(store().combo.count).toBe(1)
    expect(store().bestCombo).toBe(4)
  })

  it('a chain hit (a jelly charged, #2073) is a link in the chain but not a kill', () => {
    store().registerKill()
    advanceGameTime(1.5)
    for (let i = 0; i < 3; i++) store().registerChainHit()
    expect(store().combo).toMatchObject({ count: 4, multiplier: 2, lastKillTime: 1.5 })
    expect(store().kills).toBe(1)
    expect(store().bestCombo).toBe(4)
  })

  it('keepChain (an open boss weak point hit, #2170) restarts a live window without a link; a lapsed chain stays lapsed', () => {
    store().registerKill()
    advanceGameTime(1.5)
    store().keepChain()
    expect(store().combo).toMatchObject({ count: 1, multiplier: 1, lastKillTime: 1.5 })
    advanceGameTime(1.9)
    store().keepChain()
    expect(store().combo.lastKillTime).toBeCloseTo(3.4)
    advanceGameTime(2.5)
    store().keepChain()
    expect(store().combo.lastKillTime).toBeCloseTo(3.4)
  })

  it('resetCombo clears it', () => {
    store().registerKill()
    store().resetCombo()
    expect(store().combo).toEqual({ count: 0, multiplier: 1, lastKillTime: 0 })
  })
})

describe('addScore', () => {
  it('adds base points at 1x', () => {
    store().addScore(13)
    expect(store().score).toBe(13)
  })

  it('applies the current combo multiplier', () => {
    for (let i = 0; i < 4; i++) store().registerKill()
    store().addScore(20)
    expect(store().score).toBe(40)
    store().addScore(20)
    expect(store().score).toBe(80)
  })
})

describe('startRun', () => {
  it('resets the run, sets the level and the given seed, and opens on the loading screen', () => {
    store().addScore(50)
    store().registerShot()
    store().registerHit(false)
    store().registerKill()
    store().startRun('level2', { seed: 42 })
    expect(store()).toMatchObject({
      phase: 'loading',
      skipIntro: false,
      currentLevel: 'level2',
      runSeed: 42,
      score: 0,
      kills: 0,
      shotsFired: 0,
      hits: 0,
      bestCombo: 0,
      boss: null,
    })
    expect(store().combo).toEqual({ count: 0, multiplier: 1, lastKillTime: 0 })
  })

  it('starts at normal time when the last run ended in slow-mo (quit or restart during the last-kill slow-mo)', () => {
    store().startRun('level1', { seed: 1 })
    store().setSlowMo(0.1, 'on')
    store().setPhase('paused')
    store().startRun('level1', { seed: 1 })
    expect(store().timeScale).toBe(1)
    expect(store().frenzy).toBe('off')
  })

  it('starts from the same state as a fresh store', () => {
    const fresh = store()
    store().addScore(50)
    store().registerKill()
    store().setSlowMo(0.5, 'out')
    store().pickUpWeapon('spread')
    useGameStore.setState({ showstopperTold: 2 })
    expect(store().weapon).not.toEqual(fresh.weapon)
    store().startRun('level1', { seed: 1 })
    for (const key of ['score', 'kills', 'shotsFired', 'hits', 'bestCombo', 'combo', 'timeScale', 'frenzy', 'boss', 'weapon', 'showstopperTold'] as const)
      expect(store()[key], key).toEqual(fresh[key])
  })

  it('uses ?seed= from the URL when no seed is given', () => {
    const w = globalThis.window as unknown as { location?: { search: string } }
    w.location = { search: '?seed=777' }
    try {
      store().startRun('level1')
      expect(store().runSeed).toBe(777)
    } finally {
      delete w.location
    }
  })

  it('otherwise picks a fresh seed per run', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000)
    store().startRun('level1')
    expect(store().runSeed).toBe(1_000)
  })

  it('bumps runId every run, the same level and seed included (Restart)', () => {
    store().startRun('level1', { seed: 5 })
    const first = store().runId
    store().setPhase('paused')
    store().startRun('level1', { seed: 5 })
    expect(store().runId).toBe(first + 1)
  })

  it('keeps sceneReady for a restart of the warmed-up level, clears it for a new level (#597)', () => {
    store().startRun('level1', { seed: 5 })
    store().setSceneReady(true)
    store().startRun('level1', { seed: 5 })
    expect(store().sceneReady).toBe(true)
    store().startRun('level2', { seed: 5 })
    expect(store().sceneReady).toBe(false)
  })

  it('restarts a warm level straight into the countdown, a cold one through the loading screen, never the intro (#674)', () => {
    store().startRun('level1', { seed: 5 })
    store().setSceneReady(true)
    store().restartRun('results')
    expect(store()).toMatchObject({ phase: 'countdown', skipIntro: true, sceneReady: true })
    store().setSceneReady(false)
    store().restartRun('results')
    expect(store()).toMatchObject({ phase: 'loading', skipIntro: true })
    store().startRun('level1', { seed: 5 })
    expect(store().skipIntro).toBe(false)
  })

  it('keeps a warm level\'s loading stages for a new start of it, its scene won\'t report them again (#674)', () => {
    store().startRun('level1', { seed: 5 })
    for (const stage of ['chunk', 'scene', 'shaders', 'audio'] as const) reportLoad('level1', stage, 1)
    store().setSceneReady(true)
    store().startRun('level1', { seed: 5 })
    expect(store().phase).toBe('loading')
    expect(loadFraction()).toBeCloseTo(1, 10)
    store().startRun('level2', { seed: 5 })
    expect(loadFraction()).toBe(0)
  })

  it('lets a cold restart of the still-mounted level finish loading: its stages so far are kept (#686)', () => {
    store().startRun('level2', { seed: 5 })
    store().startRun('level1', { seed: 5 })
    for (const stage of ['chunk', 'scene'] as const) reportLoad('level1', stage, 1)
    reportLoad('level1', 'shaders', 0.4)
    store().restartRun('results')
    expect(store()).toMatchObject({ phase: 'loading', sceneReady: false })
    reportLoad('level1', 'shaders', 1)
    reportLoad('level1', 'audio', 1)
    expect(loadFraction()).toBeCloseTo(1, 10)
  })

  it('rides a Night Ride when asked, keeps it on a restart and goes back to day for the next start (#829)', () => {
    store().startRun('level1', { seed: 5, variant: 'night' })
    expect(store().runVariant).toBe('night')
    store().restartRun('results')
    expect(store().runVariant).toBe('night')
    store().startRun('level2', { seed: 5 })
    expect(store().runVariant).toBe('day')
    store().startRun('level1', { variant: 'night', mode: { mode: 'daily', dateKey: '2026-10-31' } })
    expect(store().runVariant).toBe('day')
  })
})

describe('daily runs', () => {
  const daily = { mode: 'daily', dateKey: '2026-10-31' } as const

  it('seeds a daily run from its date, and ?seed= still overrides it', () => {
    store().startRun('level2', { mode: daily })
    expect(store().runSeed).toBe(dailySeed('2026-10-31'))
    expect(store().runMode).toEqual(daily)
    const w = globalThis.window as unknown as { location?: { search: string } }
    w.location = { search: '?seed=777' }
    try {
      store().startRun('level2', { mode: daily })
      expect(store().runSeed).toBe(777)
    } finally {
      delete w.location
    }
  })

  it('a plain startRun is a campaign run', () => {
    store().startRun('level2', { mode: daily })
    store().startRun('level1', { seed: 3 })
    expect(store().runMode).toEqual({ mode: 'campaign' })
  })

  it('restartRun keeps a daily run and its seed, and reseeds a campaign run', () => {
    store().startRun('level3', { seed: 99, mode: daily })
    store().restartRun('results')
    expect(store()).toMatchObject({ currentLevel: 'level3', runSeed: 99, runMode: daily })
    vi.spyOn(Date, 'now').mockReturnValue(1_000)
    store().startRun('level1', { seed: 5 })
    store().restartRun('results')
    expect(store()).toMatchObject({ currentLevel: 'level1', runSeed: 1_000, runMode: { mode: 'campaign' } })
  })

  it('records where a run started and the last campaign level, which a Daily Run leaves alone', () => {
    store().startRun('level2', { seed: 1, from: 'title' })
    expect(store()).toMatchObject({ runFrom: 'title', lastLevel: 'level2' })
    store().restartRun('pause')
    expect(store().runFrom).toBe('pause')
    store().startRun('level4', { seed: 1, mode: daily })
    expect(store()).toMatchObject({ runFrom: 'select', lastLevel: 'level2' })
  })

  it('startNextRun starts the level the worlds focus first (`nextRunLevel`), on an all-starred save the last one played (#818)', () => {
    const levels = getAllLevels()
    useGameStore.setState({ savedScores: Object.fromEntries(levels.map((l) => [l.id, entry(l.id, 100, 3)])) })
    store().startRun('level2', { seed: 1 })
    expect(nextRunLevel(store())).toBe('level2')
    store().startNextRun('title')
    const cards = buildLevelCards(levels, store().savedScores, store().isLevelUnlocked, {})
    expect(store()).toMatchObject({ currentLevel: 'level2', runFrom: 'title', runMode: { mode: 'campaign' } })
    expect(cards[nextLevelIndex(cards, store().lastLevel)].id).toBe('level2')

    useGameStore.setState({ savedScores: { level1: entry('level1', 100, 1) } })
    expect(nextRunLevel(store())).toBe('level2')
    store().startNextRun('title')
    expect(store().currentLevel).toBe('level2')
  })

  it('saves the day best and the streak without touching campaign scores or unlocks', () => {
    store().saveDailyScore(entry('level2', 500, 2), '2026-10-30')
    store().saveDailyScore(entry('level2', 300, 1), '2026-10-31')
    store().saveDailyScore(entry('level2', 200, 1), '2026-10-31')
    expect(store().savedDaily['2026-10-31'].score).toBe(300)
    expect(store().savedDaily['2026-10-30'].score).toBe(500)
    expect(store().dailyStreak).toEqual({ count: 2, lastKey: '2026-10-31' })
    expect(store().savedScores).toEqual({})
    expect(store().isLevelUnlocked('level3')).toBe(false)
  })

  it('saveRunResult keeps a daily run apart from the campaign, and runBest reads the run mode\'s best', () => {
    store().startRun('level2', { mode: daily })
    store().saveRunResult(entry('level2', 500, 2))
    expect(store().savedDaily['2026-10-31'].score).toBe(500)
    expect(store().savedScores).toEqual({})
    expect(runBest(store())?.score).toBe(500)

    store().startRun('level2', { seed: 1 })
    expect(runBest(store())).toBeUndefined()
    store().saveRunResult(entry('level2', 300, 1))
    expect(store().savedScores.level2.score).toBe(300)
    expect(store().savedDaily['2026-10-31'].score).toBe(500)
    expect(runBest(store())?.score).toBe(300)
  })

  describe("the week's stamp card (#2625)", () => {
    const at = (time: string) => vi.setSystemTime(new Date(time))
    const finish = () => store().saveRunResult(entry('level2', 500, 2))
    beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
    afterEach(() => vi.useRealTimers())

    it('stamps a finished day once, and nothing for a quit', () => {
      at('2026-10-31T12:00:00Z')
      store().startRun('level2', { mode: daily })
      store().setPhase('levelSelect')
      expect(store().stampCard.days).toEqual([])
      store().startRun('level2', { mode: daily })
      finish()
      const card = store().stampCard
      expect(card).toEqual({ days: ['2026-10-31'], best: 1 })
      store().restartRun('results')
      finish()
      expect(store().stampCard).toBe(card)
    })

    it('stamps the day a run over midnight UTC started on, but not for a replay begun after it', () => {
      at('2026-12-31T23:59:30Z')
      store().startRun('level2', { mode: { mode: 'daily', dateKey: '2026-12-31' } })
      at('2027-01-01T00:00:40Z')
      finish()
      expect(store().stampCard.days).toEqual(['2026-12-31'])

      useGameStore.setState({ stampCard: { days: [], best: 0 } })
      store().restartRun('results')
      finish()
      expect(store().stampCard.days).toEqual([])
    })

    it("stamps the day of a tap just before midnight UTC, but not again for that run's replay", () => {
      at('2027-01-01T00:00:00.100Z')
      store().startRun('level2', { mode: { mode: 'daily', dateKey: '2026-12-31' }, day: '2026-12-31' })
      finish()
      expect(store().stampCard.days).toEqual(['2026-12-31'])

      useGameStore.setState({ stampCard: { days: [], best: 0 } })
      store().restartRun('results')
      finish()
      expect(store().stampCard.days).toEqual([])
    })

    it('leaves the card alone on a campaign ride and on a dare whose day is over', async () => {
      at('2026-11-02T12:00:00Z')
      store().startRun('level2', { seed: 1 })
      finish()
      useGameStore.setState({ dare: { levelId: dailyLevel('2026-10-31'), score: 1, seed: dailySeed('2026-10-31'), night: false, dateKey: '2026-10-31', ruled: false } })
      await store().startNextRun('title')
      finish()
      expect(store().stampCard.days).toEqual([])
    })

    it('loads a save from before it with an empty card and its streak kept, and one of its own whole', async () => {
      const load = async (state: object) => {
        memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state, version: 0 }))
        await useGameStore.persist.rehydrate()
      }
      const dailyStreak = { count: 4, lastKey: '2026-10-30' }
      await load({ savedDaily: { '2026-10-30': entry('level1', 9, 1) }, dailyStreak })
      expect(store()).toMatchObject({ dailyStreak, stampCard: { days: [], best: 0 } })
      await load({ stampCard: { days: ['2026-10-30', '2026-10-30', '2026-10-31'], best: 99 } })
      expect(store().stampCard).toEqual({ days: ['2026-10-30', '2026-10-31'], best: 7 })
    })
  })

  it('drops daily bests older than 30 days', () => {
    store().saveDailyScore(entry('level1', 1, 0), '2026-09-01')
    store().saveDailyScore(entry('level1', 1, 0), '2026-10-31')
    expect(Object.keys(store().savedDaily)).toEqual(['2026-10-31'])
  })
})

describe("the spotter's book (#2656)", () => {
  const store = () => useGameStore.getState()

  it('saves a sight or champion as it is shot, and tells the run of the first time only', () => {
    store().startRun('level1', { seed: 7, variant: 'night' })
    spot('nightSight')
    spot('nightSight')
    expect(store().feats).toEqual(['nightSight'])
    expect(store().savedMedals.level1).toEqual(['nightSight'])
    expect(JSON.parse(memoryStorage.getItem('shootercoaster-scores')!).state.savedMedals.level1).toEqual(['nightSight'])
    store().startRun('level1', { seed: 8 })
    spot('nightSight')
    expect(store().feats).toEqual([])
  })

  it.each<[string, RunMode]>([
    ['a guest ride', { mode: 'campaign', guest: true }],
    ['a called rule', { mode: 'campaign', rule: DAILY_RULES[0] }],
    ['the Daily', { mode: 'daily', dateKey: '2026-12-26' } as RunMode],
    ['a passed gun', newRound(2, ['', ''])],
  ])('keeps nothing of %s', (_, mode) => {
    store().startRun('level1', { mode })
    spot('champion')
    expect(store().savedMedals.level1 ?? []).toEqual([])
    expect(store().feats).toEqual([])
  })
})

describe('pass the gun (#2623)', () => {
  const store = () => useGameStore.getState()
  const round = () => store().runMode as PassRound
  const saved = { level: 'level1', score: 900, maxScore: 1, stars: 2, timestamp: 0 }
  const turn = (score: number) => {
    useGameStore.setState({ phase: 'playing', score })
    store().endRun(60)
    // What the results of any other mode would write.
    store().saveRunResult({ ...saved, score })
  }

  it('gives every turn the same world, seed and look, then goes round again on a new seed, and leaves the save as it was', () => {
    store().saveScore(saved)
    store().addLeaderboardEntry('level1', { score: 900, stars: 2, date: 1 })
    store().startRun('level1', { seed: 7 })
    const before = memoryStorage.getItem('shootercoaster-scores')
    expect(before).not.toBeNull()

    vi.spyOn(Date, 'now').mockReturnValue(1111)
    store().startRun('level2', { mode: newRound(3, ['ACE', '', '']), variant: 'night' })
    const rides = []
    for (const score of [500.4, 9000, 100]) {
      const { currentLevel, runSeed, runVariant } = store()
      rides.push({ currentLevel, runSeed, runVariant })
      expect(runBest(store())).toBeUndefined()
      expect(medalRun(store())).toBeNull()
      vi.spyOn(Date, 'now').mockReturnValue(2222)
      turn(score)
      expect(store().phase).toBe('results')
      if (round().scores.length < 3) store().startRun('level2', nextTurn(round(), store()))
    }
    expect(rides).toEqual(Array(3).fill({ currentLevel: 'level2', runSeed: 1111, runVariant: 'night' }))
    expect(round().scores).toEqual([500, 9000, 100])
    store().startRun('level2', roundAgain(round(), store()))
    expect(store()).toMatchObject({ runSeed: 2222, runVariant: 'night', runMode: { order: [2, 1, 0], scores: [], beat: 0 } })
    expect(memoryStorage.getItem('shootercoaster-scores')).toBe(before)
  })

  it('is gone once left: the next ride is a campaign ride, and the save holds none of it', () => {
    store().startRun('level1', { mode: newRound(2, []) })
    turn(500)
    store().setPhase('levelSelect')
    store().startRun('level1')
    expect(store().runMode).toEqual({ mode: 'campaign' })
    expect(memoryStorage.getItem('shootercoaster-scores')).not.toContain('pass')
  })
})

describe("a shared link's dare (#2559)", () => {
  const DARE: Dare = { levelId: 'level5', score: 9_000, seed: 4242, night: true, dateKey: null, ruled: false }
  const saves = () => JSON.stringify(Object.fromEntries(Object.entries(store()).filter(([k]) => /^(saved|leaderboards|daily|stampCard|lastLevel|bossRush|grandTour)/.test(k))))

  it("starts the sender's ride, and a Replay keeps its seed, score and night", async () => {
    useGameStore.setState({ dare: DARE })
    store().startDare()
    const ride = { currentLevel: 'level5', runSeed: 4242, runVariant: 'night', runMode: { mode: 'campaign', beat: 9_000, guest: true } }
    expect(store()).toMatchObject({ ...ride, phase: 'loading', dare: null })
    store().restartRun('results')
    expect(store()).toMatchObject(ride)
  })

  it('saves nothing from a world still locked, and opens neither it nor the next', async () => {
    const before = saves()
    useGameStore.setState({ dare: DARE })
    store().startDare()
    store().saveRunResult(entry('level5', 9_500, 3))
    expect(saves()).toBe(before)
    expect(store().isLevelUnlocked('level5')).toBe(false)
    expect(store().isLevelUnlocked('level6')).toBe(false)
    expect(runBest(store())).toBeUndefined()
    expect(medalRun(store())).toBeNull()
  })

  it('saves a run on an open world as any campaign run', async () => {
    useGameStore.setState({ dare: { ...DARE, levelId: 'level1', night: false } })
    store().startDare()
    expect(store()).toMatchObject({ runVariant: 'day', lastLevel: 'level1', runMode: { guest: false } })
    store().saveRunResult(entry('level1', 9_500, 1))
    expect(store().savedScores.level1.score).toBe(9_500)
    expect(store().isLevelUnlocked('level2')).toBe(true)
  })

  it("opens the day's Daily Run, its rule and saves with it, until the day is over", async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(2027, 0, 5, 12) })
    try {
      const dateKey = '2027-01-05'
      const daily: Dare = { levelId: dailyLevel(dateKey), score: 9_000, seed: dailySeed(dateKey), night: false, dateKey, ruled: true }
      useGameStore.setState({ dare: daily })
      store().startDare()
      expect(store()).toMatchObject({ currentLevel: daily.levelId, runSeed: daily.seed, runMode: { ...dailyMode(dateKey), beat: 9_000 } })
      store().saveRunResult(entry(daily.levelId, 9_500, 2))
      expect(store().savedDaily[dateKey].score).toBe(9_500)

      vi.setSystemTime(Date.UTC(2027, 0, 6, 12))
      useGameStore.setState({ dare: daily })
      store().startDare()
      expect(store()).toMatchObject({ currentLevel: daily.levelId, runSeed: daily.seed, runMode: { mode: 'campaign', beat: 0 } })
    } finally {
      vi.useRealTimers()
    }
  })

  it('is dropped by the next level, an ordinary start and the level select', async () => {
    useGameStore.setState({ dare: DARE })
    store().startDare()
    store().startRun('level6', { from: 'results' })
    expect(store().runMode).toEqual({ mode: 'campaign' })
    useGameStore.setState({ dare: DARE })
    store().setPhase('levelSelect')
    expect(store().dare).toBeNull()
    useGameStore.setState({ dare: DARE })
    store().startNextRun('title')
    expect(store()).toMatchObject({ dare: null, currentLevel: 'level1', runMode: { mode: 'campaign' } })
  })
})

describe('boss rush (#1011)', () => {
  const stages = rushStages(getAllLevels())
  const beatBoss = () => useGameStore.setState({ bossSeconds: 12 })

  it('starts a stage a few seconds before its boss, by day, outside the campaign', () => {
    store().startRun('level2', { seed: 1 })
    store().startRun(stages[0].levelId, { mode: BOSS_RUSH, variant: 'night' })
    expect(store()).toMatchObject({ runMode: BOSS_RUSH, runStartAt: stages[0].startAt, runVariant: 'day', skipIntro: true, lastLevel: 'level2' })
    store().startRun('level1', { seed: 2 })
    expect(store().runStartAt).toBe(0)
  })

  it('a beaten boss moves on to the next stage with the time so far; the last one ends on the results', () => {
    store().startRun(stages[0].levelId, { mode: BOSS_RUSH })
    const firstRun = store().runId
    beatBoss()
    store().endRun(stages[0].startAt + 10)
    expect(store()).toMatchObject({ currentLevel: stages[1].levelId, runStartAt: stages[1].startAt, skipIntro: true, bossSeconds: null })
    expect(store().runMode).toEqual({ mode: 'bossRush', stage: 1, seconds: 10 })
    expect(store().runId).toBe(firstRun + 1)
    const last = stages.length - 1
    useGameStore.setState({ runMode: { mode: 'bossRush', stage: last, seconds: 100 }, currentLevel: stages[last].levelId })
    beatBoss()
    store().endRun(stages[last].startAt + 7.5)
    expect(store()).toMatchObject({ phase: 'results', runMode: { mode: 'bossRush', stage: last, seconds: 107.5 } })
  })

  it('the timer running out on a stage ends the rush there', () => {
    store().startRun(stages[0].levelId, { mode: BOSS_RUSH })
    store().endRun(70)
    expect(store()).toMatchObject({ phase: 'results', currentLevel: stages[0].levelId, runMode: { mode: 'bossRush', stage: 0, seconds: 60 - stages[0].startAt } })
  })

  it('holds no campaign best against a rush, on any stage (#3021)', () => {
    useGameStore.setState({ savedScores: Object.fromEntries(stages.map((s) => [s.levelId, entry(s.levelId, 4000, 3)])) })
    stages.forEach((s, stage) => {
      store().startRun(s.levelId, { mode: { mode: 'bossRush', stage, seconds: 10 } })
      expect(runBest(store())).toBeUndefined()
    })
    store().startRun(stages[0].levelId, { seed: 1 })
    expect(runBest(store())?.score).toBe(4000)
    expect(rushSeconds(store())).toBe(0)
  })

  it('rushSeconds is the time the results show: none while a stage loads, stopped by the clear through the hold after it, held in a pause, carried to the next stage (#3021)', () => {
    const at = (second: number) => store().setTimeRemaining(60 - second)
    store().startRun(stages[0].levelId, { mode: BOSS_RUSH })
    at(60)
    expect(rushSeconds(store())).toBe(0)
    store().setPhase('playing')
    at(stages[0].startAt + 7)
    expect(rushSeconds(store())).toBe(7)
    store().setPhase('paused')
    expect(rushSeconds(store())).toBe(7)
    store().setPhase('playing')
    beatBoss()
    const clearedAt = stages[0].startAt + 8.25
    useGameStore.setState({ clearedAt })
    at(stages[0].startAt + 11)
    expect(rushSeconds(store())).toBe(8.25)
    store().endRun(clearedAt)
    expect(store()).toMatchObject({ runMode: { stage: 1, seconds: 8.25 }, clearedAt: null })
    expect(rushSeconds(store())).toBe(8.25)
    store().setPhase('playing')
    at(60)
    store().endRun(60.02)
    expect(store().phase).toBe('results')
    expect(rushSeconds(store())).toBe(8.25 + 60 - stages[1].startAt)
  })

  it('restart goes back to the first stage', () => {
    store().startRun(stages[0].levelId, { mode: BOSS_RUSH })
    beatBoss()
    store().endRun(50)
    store().restartRun('pause')
    expect(store()).toMatchObject({ currentLevel: stages[0].levelId, runMode: BOSS_RUSH, skipIntro: true })
  })

  it('a campaign run ends on the results as before', () => {
    store().startRun('level1', { seed: 1 })
    beatBoss()
    store().endRun(45)
    expect(store()).toMatchObject({ phase: 'results', currentLevel: 'level1', runMode: { mode: 'campaign' } })
  })

  it('keeps the fastest whole rush, persisted, and never touches the campaign saves', () => {
    store().startRun(stages[0].levelId, { mode: BOSS_RUSH })
    store().saveRunResult(entry(stages[0].levelId, 500, 3))
    expect(store().savedScores).toEqual({})
    store().saveBossRushTime(30, false)
    expect(store().bossRushBest).toBe(null)
    store().saveBossRushTime(120, true)
    store().saveBossRushTime(130, true)
    const best = { seconds: 120, stages: rushKey(stages) }
    expect(store().bossRushBest).toEqual(best)
    expect(JSON.parse(memoryStorage.getItem('shootercoaster-scores')!).state.bossRushBest).toEqual(best)
    useSettingsStore.getState().setGunFinish('brass')
    store().clearLocalData()
    expect(store().bossRushBest).toBe(null)
    expect(useSettingsStore.getState().gunFinish).toBe('house')
  })

  it('a best set on fewer stages is beaten by any whole rush over today\'s (#1221)', () => {
    useGameStore.setState({ bossRushBest: { seconds: 10, stages: rushKey(stages.slice(0, -1)) } })
    store().saveBossRushTime(500, true)
    expect(store().bossRushBest).toEqual({ seconds: 500, stages: rushKey(stages) })
  })

  it('opens once every level has a star and stays open, saved, until the data is cleared (#1221)', () => {
    const levels = getAllLevels()
    for (const l of levels.slice(0, -1)) store().saveScore(entry(l.id, 500, 1))
    expect(store().bossRushUnlocked).toBe(false)
    store().saveScore(entry(levels[levels.length - 1].id, 500, 1))
    expect(store()).toMatchObject({ bossRushUnlocked: true, grandTourUnlocked: false })
    expect(JSON.parse(memoryStorage.getItem('shootercoaster-scores')!).state.bossRushUnlocked).toBe(true)
    // A level added later has no stars: the stars alone would lock the rush again, the flag keeps it open.
    useGameStore.setState({ savedScores: { ...store().savedScores, [levels[0].id]: entry(levels[0].id, 500, 0) } })
    store().saveScore(entry(levels[1].id, 900, 3))
    expect(store().bossRushUnlocked).toBe(true)
    store().clearLocalData()
    expect(store().bossRushUnlocked).toBe(false)
  })

  it('loads open with a best saved before #1221, dropping the bare-number best', async () => {
    memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state: { bossRushBest: 95 }, version: 0 }))
    await useGameStore.persist.rehydrate()
    expect(store()).toMatchObject({ bossRushBest: null, bossRushUnlocked: true })
    memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state: {}, version: 0 }))
    await useGameStore.persist.rehydrate()
    expect(store().bossRushUnlocked).toBe(false)
  })
})

describe('the modes a save keeps open (#2356)', () => {
  const load = async (state: object) => {
    memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state, version: 0 }))
    await useGameStore.persist.rehydrate()
    return [store().bossRushUnlocked, store().grandTourUnlocked]
  }
  const everywhere = (stars: number) => Object.fromEntries(getAllLevels().map((l) => [l.id, entry(l.id, 500, stars)]))

  it("an old save's one flag, or a best from any version, keeps both", async () => {
    expect(await load({ bossRushUnlocked: true })).toEqual([true, true])
    expect(await load({ bossRushUnlocked: true, savedScores: everywhere(1) })).toEqual([true, true])
    expect(await load({ bossRushBest: 95 })).toEqual([true, true])
    expect(await load({ bossRushBest: { seconds: 95, stages: 'level1' } })).toEqual([true, true])
    expect(await load({ savedScores: everywhere(3) })).toEqual([true, true])
  })

  it("an old save's stars open what they reach under the new rules", async () => {
    expect(await load({ bossRushUnlocked: false, savedScores: everywhere(1) })).toEqual([true, false])
    expect(await load({ bossRushUnlocked: false, savedScores: everywhere(2) })).toEqual([true, true])
  })

  it('a new save keeps each on its own, whatever the stars say now', async () => {
    expect(await load({ bossRushUnlocked: true, grandTourUnlocked: false })).toEqual([true, false])
    expect(await load({ bossRushUnlocked: true, grandTourUnlocked: true })).toEqual([true, true])
  })
})

describe('two guns at once (#2693)', () => {
  it('saves nothing, keeps the look it was given and rides again as itself', () => {
    store().startRun('level1', { mode: { mode: 'together', pads: 1 }, variant: 'night' })
    const before = memoryStorage.getItem('shootercoaster-scores')
    store().setPhase('playing')
    store().addScore(5000)
    expect(runBest(store())).toBeUndefined()
    expect(medalRun(store())).toBeNull()
    store().endRun(60)
    expect(store()).toMatchObject({ phase: 'results', runVariant: 'night', runMode: { mode: 'together', pads: 1 } })
    store().saveRunResult({ level: 'level1', score: 5000, maxScore: 1, stars: 3, timestamp: 1 })
    store().restartRun('results')
    expect(store().runMode).toEqual({ mode: 'together', pads: 1 })
    expect(memoryStorage.getItem('shootercoaster-scores')).toBe(before)
  })
})

describe('grand tour (#1299)', () => {
  const stages = tourStages(getAllLevels())
  const last = stages.length - 1

  it('opens once every level has two stars and stays open, saved, until the data is cleared (#2356)', () => {
    const levels = getAllLevels()
    for (const l of levels) store().saveScore(entry(l.id, 500, l === levels[0] ? 1 : 2))
    expect(store()).toMatchObject({ bossRushUnlocked: true, grandTourUnlocked: false })
    store().saveScore(entry(levels[0].id, 900, 2))
    expect(JSON.parse(memoryStorage.getItem('shootercoaster-scores')!).state.grandTourUnlocked).toBe(true)
    useGameStore.setState({ savedScores: { ...store().savedScores, [levels[0].id]: entry(levels[0].id, 500, 0) } })
    store().saveScore(entry(levels[1].id, 900, 2))
    expect(store().grandTourUnlocked).toBe(true)
    store().clearLocalData()
    expect(store().grandTourUnlocked).toBe(false)
  })

  it('starts from its first world by name (#2356)', () => {
    store().startMode('grandTour', 'results')
    expect(store()).toMatchObject({ currentLevel: stages[0].levelId, runMode: GRAND_TOUR, runFrom: 'results', skipIntro: false })
  })

  it('starts the first world from the station with its intro, by day, outside the campaign', () => {
    store().startRun('level2', { seed: 1 })
    store().startRun(stages[0].levelId, { mode: GRAND_TOUR, variant: 'night' })
    expect(store()).toMatchObject({ runMode: GRAND_TOUR, runStartAt: 0, runVariant: 'day', skipIntro: false, lastLevel: 'level2', score: 0 })
  })

  it('a stage end moves on to the next world with the score carried; the last one ends on the results', () => {
    store().startRun(stages[0].levelId, { mode: GRAND_TOUR })
    const firstRun = store().runId
    useGameStore.setState({ score: 1200, kills: 9 })
    store().endRun(60)
    expect(store()).toMatchObject({ currentLevel: stages[1].levelId, runStartAt: 0, skipIntro: true, score: 1200, kills: 0 })
    expect(store().runMode).toEqual({ mode: 'grandTour', stage: 1, score: 1200 })
    expect(store().runId).toBe(firstRun + 1)
    store().addScore(300)
    expect(store().score).toBe(1500)
    store().startRun(stages[last].levelId, { mode: { mode: 'grandTour', stage: last, score: 9000 } })
    store().addScore(500)
    store().endRun(41)
    expect(store()).toMatchObject({ phase: 'results', currentLevel: stages[last].levelId, runMode: { mode: 'grandTour', stage: last, score: 9500 } })
  })

  it('restart goes back to the first world with no score, through the loading screen from a later world, never the intro', () => {
    store().startRun(stages[2].levelId, { mode: { mode: 'grandTour', stage: 2, score: 4000 } })
    store().setSceneReady(true)
    store().restartRun('pause')
    expect(store()).toMatchObject({ currentLevel: stages[0].levelId, runMode: GRAND_TOUR, score: 0, phase: 'loading', skipIntro: true })
  })

  it('a restart on the first world, warm, goes straight to the countdown (#674)', () => {
    store().startRun(stages[0].levelId, { mode: GRAND_TOUR })
    store().setSceneReady(true)
    useGameStore.setState({ score: 700 })
    store().restartRun('results')
    expect(store()).toMatchObject({ currentLevel: stages[0].levelId, runMode: GRAND_TOUR, score: 0, phase: 'countdown', skipIntro: true, sceneReady: true })
  })

  it('shows no campaign best on the HUD', () => {
    store().saveScore(entry(stages[1].levelId, 500, 3))
    store().startRun(stages[1].levelId, { mode: { mode: 'grandTour', stage: 1, score: 10 } })
    expect(runBest(store())).toBeUndefined()
  })

  it('keeps the highest tour score, persisted, and never touches the campaign saves', () => {
    store().startRun(stages[0].levelId, { mode: GRAND_TOUR })
    store().saveRunResult(entry(stages[0].levelId, 500, 3))
    expect(store().savedScores).toEqual({})
    store().saveGrandTourScore(20000)
    store().saveGrandTourScore(15000)
    const best = { score: 20000, stages: tourKey(stages) }
    expect(store().grandTourBest).toEqual(best)
    expect(JSON.parse(memoryStorage.getItem('shootercoaster-scores')!).state.grandTourBest).toEqual(best)
    // A best set before a world was added counts as none.
    useGameStore.setState({ grandTourBest: { score: 90000, stages: tourKey(stages.slice(0, -1)) } })
    store().saveGrandTourScore(100)
    expect(store().grandTourBest).toEqual({ score: 100, stages: tourKey(stages) })
    store().clearLocalData()
    expect(store().grandTourBest).toBe(null)
  })

  it('loads a saved best back and drops a broken one', async () => {
    const best = { score: 31000, stages: tourKey(stages) }
    memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state: { grandTourBest: best }, version: 0 }))
    await useGameStore.persist.rehydrate()
    expect(store().grandTourBest).toEqual(best)
    memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state: { grandTourBest: 31000 }, version: 0 }))
    await useGameStore.persist.rehydrate()
    expect(store().grandTourBest).toBe(null)
  })
})

describe('pause and resume', () => {
  it('resume starts the resume countdown only while paused; GO (setPhase) ends it', () => {
    store().setPhase('playing')
    store().resume()
    expect(store().resuming).toBe(false)
    store().setPhase('paused')
    store().resume()
    expect(store()).toMatchObject({ phase: 'paused', resuming: true })
    store().setPhase('playing')
    expect(store().resuming).toBe(false)
  })

  it('a pause during the resume countdown cancels it', () => {
    store().setPhase('paused')
    store().resume()
    store().setPhase('paused')
    expect(store().resuming).toBe(false)
  })

  it('Restart from the pause menu drops a pending resume', () => {
    store().setPhase('paused')
    store().resume()
    store().startRun('level1', { seed: 1 })
    expect(store().resuming).toBe(false)
  })
})

describe('photo mode (#828)', () => {
  it('opens only while paused and not counting down to resume', () => {
    store().setPhase('playing')
    store().setPhoto(true)
    expect(store().photo).toBe(false)
    store().setPhase('paused')
    store().resume()
    store().setPhoto(true)
    expect(store().photo).toBe(false)
    store().setPhase('paused')
    store().setPhoto(true)
    expect(store().photo).toBe(true)
    store().setPhoto(false)
    expect(store()).toMatchObject({ phase: 'paused', photo: false })
  })

  it('resume is a no-op while it is on: Esc / B / Start never start the countdown from a photo (#832)', () => {
    store().setPhase('paused')
    store().setPhoto(true)
    store().resume()
    expect(store()).toMatchObject({ phase: 'paused', photo: true, resuming: false })
    store().setPhoto(false)
    store().resume()
    expect(store()).toMatchObject({ phase: 'paused', photo: false, resuming: true })
  })

  it('a phase change and a restart both leave it', () => {
    for (const leave of [() => store().setPhase('levelSelect'), () => store().startRun('level1', { seed: 1 })]) {
      store().setPhase('paused')
      store().setPhoto(true)
      leave()
      expect(store().photo).toBe(false)
    }
  })
})

describe('the on-ride photo (#701)', () => {
  const blob = new Blob(['jpeg'], { type: 'image/jpeg' })

  it("keeps this run's photo, refuses a past run's, and a new run drops it with its URL revoked", () => {
    const revoked: string[] = []
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((url) => void revoked.push(url))
    store().startRun('level1', { seed: 1 })
    const { runId } = store()
    store().setRidePhoto({ runId: runId - 1, blob, width: 640, height: 480 })
    expect(store().ridePhoto).toBeNull()
    store().setRidePhoto({ runId, blob, width: 640, height: 480 })
    const photo = store().ridePhoto
    expect(photo).toMatchObject({ runId, blob, width: 640, height: 480 })
    store().startRun('level1', { seed: 1 })
    expect(store().ridePhoto).toBeNull()
    expect(revoked).toEqual([photo?.url])
  })

  it('null drops it (the level unmounting), revoking its URL once', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    store().setRidePhoto({ runId: store().runId, blob, width: 640, height: 480 })
    store().setRidePhoto(null)
    store().setRidePhoto(null)
    expect(store().ridePhoto).toBeNull()
    expect(revoke).toHaveBeenCalledTimes(1)
  })
})

describe('saveScore', () => {
  it('keeps the best score per level', () => {
    store().saveScore(entry('level1', 500, 1))
    store().saveScore(entry('level1', 300, 0))
    expect(store().savedScores.level1.score).toBe(500)
    store().saveScore(entry('level1', 900, 3))
    expect(store().savedScores.level1.score).toBe(900)
    expect(store().savedScores.level1.stars).toBe(3)
  })

  it('does not overwrite on an equal score, and keeps levels independent', () => {
    const first = entry('level2', 400, 1)
    store().saveScore(first)
    store().saveScore({ ...entry('level2', 400, 1), timestamp: 2 })
    expect(store().savedScores.level2.timestamp).toBe(first.timestamp)
    store().saveScore(entry('level3', 10, 0))
    expect(Object.keys(store().savedScores).sort()).toEqual(['level2', 'level3'])
  })

  it('keeps the highest bestCombo across runs, even when the score is not a record', () => {
    store().saveScore({ ...entry('level1', 500, 1), bestCombo: 4 })
    store().saveScore({ ...entry('level1', 300, 0), bestCombo: 9 })
    expect(store().savedScores.level1).toMatchObject({ score: 500, bestCombo: 9 })
    store().saveScore({ ...entry('level1', 800, 2), bestCombo: 2 })
    expect(store().savedScores.level1).toMatchObject({ score: 800, bestCombo: 9 })
  })

  it('accepts old entries saved without bestCombo', () => {
    useGameStore.setState({ savedScores: { level1: entry('level1', 500, 1) } })
    store().saveScore({ ...entry('level1', 100, 0), bestCombo: 3 })
    expect(store().savedScores.level1).toMatchObject({ score: 500, bestCombo: 3 })
  })

  it('opens the ending over the level select, seen from then on and kept in the save', () => {
    store().setEnding('opening')
    expect(store()).toMatchObject({ phase: 'levelSelect', ending: 'opening', endingSeen: true })
    store().setEnding(null)
    expect(store()).toMatchObject({ phase: 'levelSelect', ending: null, endingSeen: true })
    expect(JSON.parse(memoryStorage.getItem('shootercoaster-scores')!).state.endingSeen).toBe(true)
    store().clearLocalData()
    expect(store().endingSeen).toBe(false)
  })

  it('persists only saved scores and medals, leaderboards, initials, the daily record, the last level and the Boss Rush best (not score, combo or phase)', () => {
    store().addScore(42)
    store().saveScore(entry('level1', 500, 1))
    const persisted = JSON.parse(memoryStorage.getItem('shootercoaster-scores')!)
    expect(Object.keys(persisted.state)).toEqual(['savedScores', 'savedMedals', 'leaderboards', 'lastInitials', 'savedDaily', 'dailyStreak', 'stampCard', 'lastLevel', 'bossRushBest', 'bossRushUnlocked', 'grandTourUnlocked', 'grandTourBest', 'endingSeen', 'savedRuleScores'])
    expect(persisted.state.savedScores.level1.score).toBe(500)
  })
})

describe('leaderboard', () => {
  it('enters a run under the last initials and renames it in place', () => {
    expect(store().addLeaderboardEntry('level1', { score: 500, stars: 1, date: 7 })).toBe(0)
    expect(store().leaderboards.level1[0]).toEqual({ initials: 'AAA', score: 500, stars: 1, date: 7, ruleset: '60s' })
    store().setEntryInitials('level1', 7, 'zed')
    expect(store().leaderboards.level1[0].initials).toBe('ZED')
    expect(store().lastInitials).toBe('ZED')
    expect(store().addLeaderboardEntry('level1', { score: 900, stars: 3, date: 8 })).toBe(0)
    expect(store().leaderboards.level1.map((e) => e.initials)).toEqual(['ZED', 'ZED'])
  })

  it('a run that misses a full board changes nothing', () => {
    for (let i = 0; i < 10; i++) store().addLeaderboardEntry('level2', { score: 1000 + i, stars: 1, date: i })
    const before = store().leaderboards
    expect(store().addLeaderboardEntry('level2', { score: 999, stars: 1, date: 99 })).toBeNull()
    expect(store().leaderboards).toBe(before)
  })

  it('round-trips through storage', async () => {
    store().addLeaderboardEntry('level1', { score: 500, stars: 1, date: 7 })
    store().setEntryInitials('level1', 7, 'BOB')
    const saved = memoryStorage.getItem('shootercoaster-scores')!
    useGameStore.setState(initial, true)
    memoryStorage.setItem('shootercoaster-scores', saved)
    await useGameStore.persist.rehydrate()
    expect(store().leaderboards.level1[0]).toMatchObject({ initials: 'BOB', score: 500 })
    expect(store().lastInitials).toBe('BOB')
  })

  it('loads without the long runs from before the 60 s rules, keeping their stars (#458)', async () => {
    const limit = campaignScoreLimits().level5.maxScore
    const old = (score: number, initials: string) => ({ initials, score, stars: 3, date: score })
    memoryStorage.setItem('shootercoaster-scores', JSON.stringify({
      state: {
        savedScores: { level5: { level: 'level5', score: limit + 1, maxScore: 1, stars: 3, timestamp: 1 } },
        leaderboards: { level5: [old(limit + 1, 'OLD'), old(limit - 1, 'MOD')] },
        lastInitials: 'OLD',
      },
      version: 0,
    }))
    await useGameStore.persist.rehydrate()
    expect(store().leaderboards.level5.map((e) => e.initials)).toEqual(['MOD'])
    expect(store().savedScores.level5).toMatchObject({ score: limit + 1, stars: 3 })
    expect(store().lastInitials).toBe('OLD')
  })

  it('loads the bests under called house rules, and a save from before them (#2516)', async () => {
    const rules = { 'level1:spread': entry('level1', 700, 2) }
    const load = async (state: object) => {
      memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state, version: 0 }))
      await useGameStore.persist.rehydrate()
      return store()
    }
    const old = { savedScores: { level1: entry('level1', 500, 1) }, endingSeen: true }
    expect((await load({ ...old, savedRuleScores: { 'level1:spread': entry('level1:spread', 700, 2), 'level2:night': 'junk' } })).savedRuleScores).toEqual(rules)
    expect(await load(old)).toMatchObject({ savedRuleScores: {}, endingSeen: true, savedScores: { level1: { score: 500 } } })
    store().clearLocalData()
    expect(store().savedRuleScores).toEqual({})
  })

  it('the daily record round-trips through storage beside the boards', async () => {
    store().saveDailyScore(entry('level2', 400, 2), '2026-10-31')
    const saved = memoryStorage.getItem('shootercoaster-scores')!
    useGameStore.setState(initial, true)
    memoryStorage.setItem('shootercoaster-scores', saved)
    await useGameStore.persist.rehydrate()
    expect(store().savedDaily['2026-10-31']).toMatchObject({ level: 'level2', score: 400, stars: 2 })
    expect(store().dailyStreak).toEqual({ count: 1, lastKey: '2026-10-31' })
    expect(store().leaderboards).toEqual({})
  })

  it.each([
    ['not JSON', '{oops'],
    ['null state', JSON.stringify({ state: null, version: 0 })],
    [
      'wrong types',
      JSON.stringify({
        state: { savedScores: 'x', leaderboards: [1], lastInitials: 42, savedDaily: { nope: {} }, dailyStreak: { count: 'x' }, stampCard: { days: [3, 'x'], best: 'x' } },
        version: 0,
      }),
    ],
  ])('falls back to empty data on corrupt storage (%s)', async (_, raw) => {
    memoryStorage.setItem('shootercoaster-scores', raw)
    await useGameStore.persist.rehydrate()
    expect(store().savedScores).toEqual({})
    expect(store().leaderboards).toEqual({})
    expect(store().lastInitials).toBe('AAA')
    expect(store().savedDaily).toEqual({})
    expect(store().dailyStreak).toEqual({ count: 0, lastKey: null })
    expect(store().stampCard).toEqual({ days: [], best: 0 })
    expect(store().isLevelUnlocked('level2')).toBe(false)
  })

  it('a save from before the leaderboard starts the board with its best', async () => {
    memoryStorage.setItem('shootercoaster-scores', JSON.stringify({ state: { savedScores: { level1: entry('level1', 800, 2) } }, version: 0 }))
    await useGameStore.persist.rehydrate()
    expect(store().leaderboards.level1).toEqual([{ initials: '---', score: 800, stars: 2, date: 1 }])
    expect(store().isLevelUnlocked('level2')).toBe(true)
  })

  it('clearLocalData wipes scores, unlocks, boards and the daily record', () => {
    store().saveScore(entry('level1', 500, 1))
    store().addLeaderboardEntry('level1', { score: 500, stars: 1, date: 7 })
    store().setEntryInitials('level1', 7, 'BOB')
    store().saveDailyScore(entry('level1', 300, 1), '2026-10-31')
    useGameStore.setState({ stampCard: { days: ['2026-10-31'], best: 5 } })
    store().startRun('level1', { seed: 1 })
    store().clearLocalData()
    expect(store().lastLevel).toBeNull()
    expect(store().savedScores).toEqual({})
    expect(store().leaderboards).toEqual({})
    expect(store().savedDaily).toEqual({})
    expect(store().dailyStreak).toEqual({ count: 0, lastKey: null })
    expect(store().stampCard).toEqual({ days: [], best: 0 })
    expect(store().lastInitials).toBe('AAA')
    expect(store().isLevelUnlocked('level2')).toBe(false)
  })
})

describe('isLevelUnlocked', () => {
  const levels = getAllLevels()

  it('only level1 is unlocked on a fresh save', () => {
    expect(store().isLevelUnlocked('level1')).toBe(true)
    for (const l of levels.slice(1)) expect(store().isLevelUnlocked(l.id), l.id).toBe(false)
  })

  it('an unknown level id is never unlocked', () => {
    expect(store().isLevelUnlocked('level99')).toBe(false)
  })

  it('a 0-star result does not unlock the next level', () => {
    store().saveScore(entry('level1', 10, 0))
    expect(store().isLevelUnlocked('level2')).toBe(false)
  })

  it('earning 1+ star unlocks exactly the next level in the nextLevel chain', () => {
    for (const l of levels) {
      if (!l.nextLevel) continue
      useGameStore.setState({ savedScores: {} })
      expect(store().isLevelUnlocked(l.nextLevel), `${l.nextLevel} before`).toBe(false)
      store().saveScore(entry(l.id, 500, 1))
      expect(store().isLevelUnlocked(l.nextLevel), `${l.nextLevel} after ${l.id}`).toBe(true)
    }
  })
})

describe('medal stats (#879)', () => {
  beforeEach(() => {
    resetGameTime()
    store().startRun('level1')
  })

  it('counts shots and hits inside a FRENZY apart, and golden balloons', () => {
    store().registerShot(2)
    store().registerHit(false)
    store().setSlowMo(0.35, 'on')
    store().registerShot(3)
    store().registerHit(true)
    store().setSlowMo(1, 'off')
    store().addFeat('goldenBalloon')
    expect(store()).toMatchObject({ shotsFired: 5, hits: 2, frenzyShots: 3, frenzyHits: 1, feats: ['goldenBalloon'] })
  })

  it('records the word of each set piece for the medals, and a new run forgets them (#2463)', () => {
    store().startRun('level1')
    store().addFeat('goldenTarget')
    store().addFeat('Blind!')
    store().addFeat('Blind!')
    expect(medalRun(store())?.feats).toEqual(['goldenTarget', 'Blind!', 'Blind!'])
    store().startRun('level1')
    expect(medalRun(store())?.feats).toEqual([])
  })

  it('remembers the whale freed for the Kraken to read, and a new run nets it again (#1486)', () => {
    store().startRun('level3')
    expect(store().whaleFreed).toBe(false)
    store().freeWhale()
    expect(store().whaleFreed).toBe(true)
    store().startRun('level3')
    expect(store().whaleFreed).toBe(false)
  })

  it("times the boss from its arrival to its defeat in game seconds, once", () => {
    const hud = { name: 'Boss', hp: [1], maxHp: [1], harm: 1, defeated: false }
    advanceGameTime(40)
    store().setBoss(hud)
    advanceGameTime(5)
    store().setBoss(hud)
    expect(store().bossSeconds).toBeNull()
    advanceGameTime(6)
    store().setBoss({ ...hud, defeated: true })
    advanceGameTime(2)
    store().setBoss({ ...hud, defeated: true })
    store().setBoss(null)
    expect(store().bossSeconds).toBeCloseTo(11)
    store().startRun('level1')
    expect(store()).toMatchObject({ bossArrivedAt: null, bossSeconds: null, feats: [], frenzyShots: 0 })
  })

  it('keeps every medal a level has won, and Clear local data wipes them', () => {
    store().saveMedals('level1', ['hotStreak'])
    store().saveMedals('level1', ['goldRush'])
    store().saveMedals('level1', [])
    expect(store().savedMedals).toEqual({ level1: ['hotStreak', 'goldRush'] })
    store().clearLocalData()
    expect(store().savedMedals).toEqual({})
  })
})

describe('the kill-cam clip (#1309)', () => {
  const frames = () => [{ width: 280, height: 210 }, { width: 280, height: 210 }] as unknown as HTMLCanvasElement[]
  const clip = (f: HTMLCanvasElement[]) => ({ runId: store().runId, boss: 'Golden Blimp', frames: f, stamps: [0, 0.1], killIndex: 1, width: 280, height: 210 })

  it('frees canvases by zeroing them', () => {
    const f = frames()
    freeFrames(f)
    expect(f.map(({ width, height }) => [width, height])).toEqual([[0, 0], [0, 0]])
  })

  it('frees the clip when it is replaced, dropped or a new run starts', () => {
    const first = frames()
    store().setKillCam(clip(first))
    const second = frames()
    store().setKillCam(clip(second))
    expect(first[0].width).toBe(0)
    expect(store().killCam?.frames).toBe(second)
    store().setKillCam(null)
    expect(second[0].width).toBe(0)
    const third = frames()
    store().setKillCam(clip(third))
    store().startRun('level1')
    expect(third[1].height).toBe(0)
    expect(store().killCam).toBeNull()
  })
})

describe('hits never exceed targets (#1745)', () => {
  const limits = campaignScoreLimits()
  /** The results' "N of M hit" line for the store as it stands, through the same selector the board reads. */
  const hitsLine = () => {
    const s = store()
    const run = { targetsHit: targetsHit(s), totalEnemies: s.totalEnemies, hits: 0, shotsFired: 0, bestCombo: 0, tricks: 0, chainLostAt: null, secondsLeft: 0, bystanders: null }
    const [hit, total] = runLines(run).find((l) => l.stat === 'hits')!.text.split(' of ').map((n) => parseInt(n, 10))
    return { hit, total }
  }

  it.each(getAllLevels().map((l) => [l.id, l] as const))('%s: a run that shoots everything reads every target hit, no more', (id, level) => {
    store().startRun(id)
    // Every wave met (the hard route's too) and every enemy a kill frees: the spawner's tally, all of it shot.
    const spawned = level.enemies.reduce((n, w) => addedBy(w).reduce((m, g) => m + g.count, n + w.count), 0)
    const { hit, total } = enemyCounts(spawned, spawned, 0)
    store().setEnemyCounts(hit, total)
    // Every kill the combo counts besides: boss weak points, the golden target, bonus targets and the rest.
    for (let i = 0; i < limits[id].maxKills; i++) store().registerKill()
    expect(store().kills).toBeGreaterThan(spawned)
    expect(hitsLine()).toEqual({ hit: spawned, total: spawned })
  })

  it('reads an escaped enemy as a miss, kept in the total, mid-run (#2101)', () => {
    store().startRun('level1')
    const { hit, total } = enemyCounts(10, 4, 1)
    store().setEnemyCounts(hit, total)
    for (let i = 0; i < 12; i++) store().registerKill()
    expect(hitsLine()).toEqual({ hit: 4, total: 10 })
  })

  it('covers every level, the ten shipped at least', () => {
    expect(getAllLevels().length).toBeGreaterThanOrEqual(10)
  })
})
