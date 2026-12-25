/** Saves: best scores, leaderboards (local and online), the Daily Run and medals. */
import { setOnlineEndpointOverride } from '@/app/onlineLeaderboard'
import { type DailyStreak, type StampCard, dailyKey, dailyLevel, dailySeed } from '@/levels/daily'
import { eventBus } from '@/core/EventBus'
import type { GunFinish } from '@/combat/gunFinish'
import { useSettingsStore } from '@/store/useSettingsStore'
import type { MedalRun } from '@/levels/medals'
import { medalRun, useGameStore } from '@/store/useGameStore'
import type { LeaderboardEntry, RunMode, ScoreEntry } from '@/types/game'
import { e2eLevelSelect } from '../e2eState'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Replace the saved best scores / stars (persisted to localStorage like real saves). */
    setSavedScores: (scores: Record<string, ScoreEntry>) => void
    /** Replace the local leaderboards (and `lastInitials`), persisted like real saves. */
    setLeaderboards: (boards: Record<string, LeaderboardEntry[]>, lastInitials?: string) => void
    leaderboards: () => { boards: Record<string, LeaderboardEntry[]>; lastInitials: string }
    /** Point the results screen's online board at `endpoint` (the smoke stubs it with `page.route`); null turns it off again. */
    onlineBoard: (endpoint: string | null) => void
    /** The Daily Run: today's UTC key, seed and level, the current run's mode (with its house rule), the saved daily bests, the streak and the week's stamp card. */
    daily: () => {
      dateKey: string
      seed: number
      level: string
      runMode: RunMode
      savedDaily: Record<string, ScoreEntry>
      streak: DailyStreak
      stampCard: StampCard
    }
    /** The lazy medals chunk (`levels/medals.ts`) has loaded: the medal calls below throw until it has, so a step waits on this first (#1201). */
    medalsReady: () => boolean
    /** The medal ids the current run has won so far (`levels/medals.ts` `medalsWon`, #879). */
    medalsWon: () => string[]
    /** What the current run did that medals read; null on a daily. */
    medalRun: () => MedalRun | null
    /** A level's medal ids in order, and the saved medals to put in the store (and so localStorage). */
    levelMedalIds: (levelId: string) => string[]
    setSavedMedals: (medals: Record<string, string[]>) => void
    /** Put a stamp card in the store, e.g. a best week of five to open the Stamp ink finish. */
    setStampCard: (card: StampCard) => void
    /** Fit a gun finish (#2560), won or not, mid-ride too. */
    setGunFinish: (id: GunFinish['id']) => void
    /** Board up `n` stand-in worlds past the last on the level select opened next (#1191: its wall at ten worlds); 0 clears them. */
    setExtraWorlds: (n: number) => void
    /** Sends the current level's world medal its set piece's word, as often as it asks, so the run wins it (#2463). */
    primeWorldMedal: () => void
  }
}

export default defineHook({
  install: () => {
    // The medal table loads with the screens, not with this hook: a step that calls a medal API waits on `medalsReady()` first (#1201).
    let medals: typeof import('@/levels/medals') | null = null
    void import('@/levels/medals').then((m) => (medals = m))
    // Throw rather than answer "no medals" while the chunk is on its way: a slow runner's failure then says so.
    const loadedMedals = () => {
      if (!medals) throw new Error('the medals chunk (@/levels/medals) has not loaded yet')
      return medals
    }
    return {
      setSavedScores: (scores: Record<string, ScoreEntry>) => useGameStore.setState({ savedScores: scores }),
      setLeaderboards: (boards, lastInitials) =>
        useGameStore.setState(lastInitials === undefined ? { leaderboards: boards } : { leaderboards: boards, lastInitials }),
      leaderboards: () => {
        const s = useGameStore.getState()
        return { boards: s.leaderboards, lastInitials: s.lastInitials }
      },
      onlineBoard: (endpoint) => setOnlineEndpointOverride(endpoint),
      daily: () => {
        const dateKey = dailyKey(new Date())
        const s = useGameStore.getState()
        return {
          dateKey,
          seed: dailySeed(dateKey),
          level: dailyLevel(dateKey),
          runMode: s.runMode,
          savedDaily: s.savedDaily,
          streak: s.dailyStreak,
          stampCard: s.stampCard,
        }
      },
      medalsReady: () => medals !== null,
      medalRun: () => medalRun(useGameStore.getState()),
      medalsWon: () => {
        const s = useGameStore.getState()
        return s.currentLevel ? loadedMedals().medalsWon(s.currentLevel, medalRun(s)) : []
      },
      primeWorldMedal: () => {
        const world = loadedMedals().levelMedals(useGameStore.getState().currentLevel ?? '').find((m) => m.feat.kind === 'setPiece')
        if (world?.feat.kind !== 'setPiece') return
        for (let i = 0; i < world.feat.count; i++) eventBus.emit('wave:announce', world.feat.word)
      },
      levelMedalIds: (levelId) => loadedMedals().levelMedals(levelId).map((m) => m.id),
      setGunFinish: (id) => useSettingsStore.getState().setGunFinish(id),
      setSavedMedals: (medals) => useGameStore.setState({ savedMedals: medals }),
      setStampCard: (card) => useGameStore.setState({ stampCard: card }),
      setExtraWorlds: (n) => {
        e2eLevelSelect.extraWorlds = n
      },
    }
  },
})
