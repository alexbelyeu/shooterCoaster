/** Levels and the run's flow: start, restart, phase, level time, the title's clock, errors and the run log. */
import { endSlowMo, setTimeScaleOverride } from '@/combat/slowMo.hot'
import { getAllLevels } from '@/levels/LevelRegistry'
import { levelWeather, weatherSeconds } from '@/levels/environments/shared/weatherPulse'
import { dailyKey } from '@/levels/daily'
import type { DailyRule } from '@/levels/dailyRules'
import { tourStages } from '@/levels/grandTour'
import { useGameStore } from '@/store/useGameStore'
import type { GamePhase, RideVariant } from '@/types/game'
import type { EnemyWave } from '@/types/level'
import { resetRunTally } from '../e2eDefaults'
import { modelPlayer } from './shared'
import type { SCTestApi } from '../e2eHook'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Every level in play order, its `nextLevel` and whether the unlock rule opens it now. */
    levels: () => { id: string; name: string; maxScore: number; starThresholds: [number, number, number]; nextLevel: string | null; unlocked: boolean; weather: E2ELevelWeather | null; overgrowth: boolean }[]
    /** Start a level; `seed` pins the run seed (enemy spawns), else `?seed=` or a fresh one; `variant` a Night Ride (#829). */
    startLevel: (id: string, seed?: number, variant?: RideVariant) => void
    /** Start a Daily Run of a level under a house rule (#2417), whatever the date (`dateKey`, today's by default). The caller brings the rule. */
    startRuled: (id: string, rule: DailyRule | undefined, dateKey?: string) => void
    /** Start the Grand Tour on stage `stage` (0-based) with `score` carried in, as a stage's end moves it on (#1299). */
    startTourStage: (stage: number, score: number) => void
    /** The current run's `runVariant`: day, or the level's Night Ride. */
    variant: () => RideVariant
    /** `restartRun`, as Replay / R / the pause menu's Restart do: a warm level goes straight to the countdown (#674). */
    restartLevel: () => void
    phase: () => string
    /** Jump to a UI phase (e.g. `levelSelect`) without clicking through the screens before it. */
    setPhase: (phase: GamePhase) => void
    errors: string[]
    /**
     * Every phase or level change since load (#933), oldest first, at most `RUN_LOG_MAX`: the page time (ms), the frame,
     * and the top of the stack that made it, so a check that finds the page in another run can say what started it.
     */
    runLog: { ms: number; frame: number; phase: GamePhase; level: string | null; from: string }[]
    /** Seconds the level timer and game clock advance per playing frame instead of the frame time; null is normal play. */
    timerStep: number | null
    /** Most seconds the level timer and game clock advance per playing frame (a slower frame counts as this much); null
     *  is normal play. Lets the smoke sample the same moment of a level on any runner; `timerStep` overrides it. */
    timerStepMax: number | null
    /** Level time the timer, game clock and ride stop at, exactly, on the frame that reaches it (#487): the smoke's ride
     *  stops there on any runner, not wherever its poll catches it (10.2-10.7 s on CI). null is normal play. */
    stopAtLevelTime: number | null
    /** True holds the level timer (no time runs out, no wave or boss comes due) while the game clock, enemies, effects and
     *  combo keep running: the smoke's checks then see one moment of the level however long they take on a slow runner. */
    holdLevelTime: boolean
    /** True while a test keeps the loading screen up by holding a chunk back: the wait counts as no stalled load (#3069). */
    holdLoad: boolean
    /** Seconds since the title appeared, held: the title camera's pose stays there (the poster render, `npm run og -- --poster`). null runs it. */
    titleTime: number | null
    /** Idle ms before the title's attract mode (#419); null (every `?e2e=1` page starts so) never enters it. */
    titleAttractIdleMs: number | null
    /** Force the results phase. */
    endLevel: () => void
    /** The run's score, for a results screen with the stars a step needs. */
    setScore: (score: number) => void
    /** Override the game time scale (0 freezes camera + enemies; 1 hands it back to the slow-mo envelopes, `combat/slowMo.hot.ts`). */
    setTimeScale: (s: number) => void
    /** Ends a Frenzy or last-kill slow-mo now: `holdFeedback` and a time scale of 0 each keep one up for good. An overridden time scale stays. */
    endSlowMo: () => void
    /** The current level's lazy scene has loaded, mounted and warmed up: `startLevel` enters `playing` before that (#464). */
    levelReady: () => boolean
  }
}

/** A level's weather pulse as `levels()` lists it: its kind, the level time its wave arrives, how long it lasts and the seconds from its wave to its height. */
export interface E2ELevelWeather {
  kind: string
  at: number
  seconds: number
  peak: number
}

function e2eWeather(waves: readonly EnemyWave[]): E2ELevelWeather | null {
  const weather = levelWeather(waves)
  return weather && { kind: weather.kind, at: weather.wave.spawnDelay ?? 0, seconds: weatherSeconds(weather.pulse), peak: weather.pulse.riseS }
}

const RUN_LOG_MAX = 40

/** Appends phase / level changes to `runLog`; the subscriber runs inside the store's `set`, so its stack names the caller. */
function logRunChanges(api: SCTestApi) {
  useGameStore.subscribe((next, prev) => {
    if (next.phase === prev.phase && next.currentLevel === prev.currentLevel) return
    const from = (new Error().stack ?? '').split('\n').slice(2, 6).map((l) => l.trim()).join(' < ')
    api.runLog.push({ ms: Math.round(performance.now()), frame: api.frames, phase: next.phase, level: next.currentLevel, from })
    if (api.runLog.length > RUN_LOG_MAX) api.runLog.shift()
  })
}

export default defineHook({
  install: (api) => {
    window.addEventListener('error', (e) => api.errors.push(String(e.error?.stack ?? e.message)))
    window.addEventListener('unhandledrejection', (e) => api.errors.push(String(e.reason)))
    logRunChanges(api)
    return {
      levels: () => {
        const { isLevelUnlocked } = useGameStore.getState()
        return getAllLevels().map((l) => ({
          id: l.id, name: l.name, maxScore: l.maxScore, starThresholds: l.starThresholds, nextLevel: l.nextLevel, unlocked: isLevelUnlocked(l.id),
          weather: e2eWeather(l.enemies), overgrowth: !!l.mechanics?.overgrowth,
        }))
      },
      startLevel: (id: string, seed?: number, variant?: RideVariant) => {
        resetRunTally()
        useGameStore.getState().startRun(id, { seed, variant })
      },
      startRuled: (id, rule, dateKey = dailyKey(new Date())) => {
        resetRunTally()
        useGameStore.getState().startRun(id, { mode: { mode: 'daily', dateKey, rule } })
      },
      startTourStage: (stage, score) => {
        resetRunTally()
        useGameStore.getState().startRun(tourStages(getAllLevels())[stage].levelId, { mode: { mode: 'grandTour', stage, score } })
      },
      variant: () => useGameStore.getState().runVariant,
      restartLevel: () => {
        resetRunTally()
        useGameStore.getState().restartRun('results')
      },
      levelReady: () => {
        const { sceneReady, currentLevel } = useGameStore.getState()
        return sceneReady && api.shaderWarmup?.levelId === currentLevel
      },
      setPhase: (phase: GamePhase) => useGameStore.getState().setPhase(phase),
      phase: () => useGameStore.getState().phase,
      errors: [],
      runLog: [],
      timerStep: null,
      timerStepMax: null,
      stopAtLevelTime: null,
      holdLevelTime: false,
      holdLoad: false,
      titleTime: null,
      titleAttractIdleMs: null,
      endLevel: () => {
        modelPlayer.autoFire = false
        const { runMode, endRun, setPhase } = useGameStore.getState()
        // A passed gun's turn (#2623) puts its score in the round as it ends.
        if (runMode.mode === 'pass') endRun(0)
        else setPhase('results')
      },
      setScore: (score: number) => useGameStore.setState({ score }),
      setTimeScale: (s: number) => setTimeScaleOverride(s === 1 ? null : s),
      endSlowMo: () => endSlowMo(),
    }
  },
})
