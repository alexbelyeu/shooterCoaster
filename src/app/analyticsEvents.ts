import type { LoadStage } from '@/core/loadProgress'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import { runStars } from '@/levels/scoring'
import type { GamePhase, RunFrom, RunMode } from '@/types/game'
import { calledRule, dareScore } from '@/store/useGameStore'
import { isInRun, type InRunPhase } from '@/store/startPhase'
import type { ShareMethod } from '@/ui/share'

/** At most 2 properties per event (Vercel Pro), no free text; keep docs/marketing/README.md in sync. */
export type AnalyticsEvent =
  /** `from`: the screen that started it, `daily` for any Daily Run, `rule` under a called house rule, `pass` for a turn of a passed gun: no third property fits the cap. */
  | { name: 'level_start'; props: { level: string; from: RunFrom | 'daily' | 'rule' | 'challenge' | 'pass' | 'together' } }
  | { name: 'level_complete'; props: { level: string; stars: number } }
  /** `progress_pct`: share of the level timer used, floored to tens. */
  | { name: 'level_quit'; props: { level: string; progress_pct: number } }
  /** The page went away mid-run (#1208), or the run broke (`BrokenStage`). `stage` folds in the loading screen's wait and what it waited on (#2226, #3017) or the ride's
   * `level_quit` tens: one property, not two, within the 2-property cap. */
  | { name: 'level_abandon'; props: { level: string; stage: AbandonStage } }
  /** `level` is `daily` for a Daily Run's share (#268), like `level_start`'s `from`: the day's level follows from its date. */
  | { name: 'share'; props: { level: string; method: ShareMethod } }
  /** A finished campaign ride's p95 frame time (#2967), sent beside its `level_complete`. */
  | { name: 'ride_smoothness'; props: { level: string; p95: SmoothnessBucket } }

/** Upper bounds in ms, inclusive: 60, 40, 30 and 20 fps. */
const SMOOTHNESS_BUCKETS = [17, 25, 34, 50] as const

export type SmoothnessBucket = `le${(typeof SMOOTHNESS_BUCKETS)[number]}` | 'gt50'

/** Each bucket is named after the seconds it starts at; the last is open-ended. */
const LOADING_BUCKETS = [30, 10, 3, 0] as const

/** `frames`: all loaded, the level's first frames still drawing under the screen. */
type LoadingStage = `loading_${(typeof LOADING_BUCKETS)[number]}_${LoadStage | 'frames'}`

/** What broke a run (#2986): a chunk it needs didn't load, the WebGL context was lost, or an error nothing caught. */
export type BrokenStage = 'chunk' | 'context_lost' | 'error'

export type AbandonStage = LoadingStage | 'intro' | 'countdown' | `playing_${number}` | BrokenStage

/** Bus event the results screen emits on a completed share: `(levelId, method, daily)`. */
export const SHARED_EVENT = 'results:shared'

export function shareEvent(level: string, method: ShareMethod, daily: boolean): AnalyticsEvent {
  return { name: 'share', props: { level: daily ? 'daily' : level, method } }
}

export interface RunSnapshot {
  phase: GamePhase
  /** Bumped by every `startRun`: a Restart from the pause menu starts a run without leaving one. */
  runId: number
  currentLevel: string | null
  runMode: RunMode
  runFrom: RunFrom
  score: number
  timeRemaining: number
}

export function tensPercent(fraction: number): number {
  return Math.min(100, Math.max(0, Math.floor(fraction * 10) * 10))
}

function loadingStage(waitedMs: number, waitingOn: LoadStage | null): LoadingStage {
  return `loading_${LOADING_BUCKETS.find((from) => waitedMs >= from * 1000) ?? 0}_${waitingOn ?? 'frames'}`
}

const isSideMode = (mode: RunMode) => mode.mode === 'bossRush' || mode.mode === 'grandTour'

export function analyticsEventFor(prev: RunSnapshot, next: RunSnapshot): AnalyticsEvent | null {
  const newRun = next.runId !== prev.runId
  if (prev.phase === next.phase && !newRun) return null
  // A Boss Rush (#1011) or a Grand Tour (#1299) is no level's start, finish or quit.
  if (isSideMode(next.runMode)) return null
  const config = next.currentLevel ? getLevelConfig(next.currentLevel) : undefined
  if (!config) return null
  const level = config.id

  if (isInRun(next.phase) && (newRun || !isInRun(prev.phase))) {
    const mode = next.runMode
    const from = mode.mode === 'pass' || mode.mode === 'together' ? mode.mode : dareScore(mode) !== undefined ? 'challenge' : mode.mode === 'daily' ? 'daily' : calledRule(mode) ? 'rule' : next.runFrom
    return { name: 'level_start', props: { level, from } }
  }
  if (next.phase === 'results' && prev.phase === 'playing') {
    return {
      name: 'level_complete',
      props: { level, stars: runStars(next.score, config) },
    }
  }
  if (isInRun(prev.phase) && (next.phase === 'levelSelect' || next.phase === 'title')) {
    return {
      name: 'level_quit',
      props: { level, progress_pct: tensPercent(1 - next.timeRemaining / RUN_SECONDS) },
    }
  }
  return null
}

export function smoothnessBucket(p95Ms: number): SmoothnessBucket {
  const bound = SMOOTHNESS_BUCKETS.find((ms) => p95Ms <= ms)
  return bound ? `le${bound}` : 'gt50'
}

/** Once per level per page load; a ride with no timed frames (`p95Ms` 0) doesn't use up its level's event. */
export function createRideSmoothness() {
  const sent = new Set<string>()
  return (event: AnalyticsEvent, mode: RunMode, p95Ms: number): AnalyticsEvent | null => {
    if (event.name !== 'level_complete' || mode.mode !== 'campaign' || !p95Ms) return null
    const { level } = event.props
    if (sent.has(level)) return null
    sent.add(level)
    return { name: 'ride_smoothness', props: { level, p95: smoothnessBucket(p95Ms) } }
  }
}

/** The in-run phases a stage is named after; `paused` keeps the stage it paused in (closing a tab blurs and hides it first). */
type StagePhase = Exclude<InRunPhase, 'paused'>

/**
 * A run's custom events from store changes, `pagehide` (#1208) and what breaks a run (#2986): `level_start` plus exactly
 * one of `level_complete`, `level_quit` or `level_abandon`. An abandoned run that plays on (restored from the back/forward
 * cache, or after an error it survived) reports nothing more, so a run never sends two endings. No DOM: `main.tsx` feeds
 * it the store, the window's events, a clock in milliseconds and the stage the load waits on.
 */
export function createRunEvents(clock: () => number, waitingOn: () => LoadStage | null) {
  let open: { runId: number; stage: StagePhase; since: number } | null = null
  let abandonedRunId: number | null = null

  function abandon(now: RunSnapshot, stage: AbandonStage): AnalyticsEvent | null {
    if (!open || open.runId !== now.runId || open.runId === abandonedRunId) return null
    const config = now.currentLevel ? getLevelConfig(now.currentLevel) : undefined
    if (!config) return null
    abandonedRunId = open.runId
    return { name: 'level_abandon', props: { level: config.id, stage } }
  }

  return {
    change(prev: RunSnapshot, next: RunSnapshot): AnalyticsEvent | null {
      if (next.phase !== prev.phase || next.runId !== prev.runId) {
        if (isSideMode(next.runMode) || !isInRun(next.phase)) open = null
        else if (next.phase !== 'paused') open = { runId: next.runId, stage: next.phase, since: clock() }
        else if (open?.runId !== next.runId) open = { runId: next.runId, stage: 'playing', since: clock() }
      }
      const event = analyticsEventFor(prev, next)
      if (event && event.name !== 'level_start' && next.runId === abandonedRunId) return null
      return event
    },
    pageHide(now: RunSnapshot): AnalyticsEvent | null {
      if (!open) return null
      let stage: AbandonStage
      if (open.stage === 'loading') stage = loadingStage(clock() - open.since, waitingOn())
      else if (open.stage === 'playing') stage = `playing_${tensPercent(1 - now.timeRemaining / RUN_SECONDS)}`
      else stage = open.stage
      return abandon(now, stage)
    },
    broke: (stage: BrokenStage, now: RunSnapshot) => abandon(now, stage),
  }
}
