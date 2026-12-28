import { useEffect, useRef, useLayoutEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { runPace, useGameStore } from '@/store/useGameStore'
import { resetComboRuntime, tickCombo } from '@/combat/comboRuntime.hot'
import { endSlowMo, resetSlowMo, tickSlowMo } from '@/combat/slowMo.hot'
import { markStartup } from '@/core/startupMarks'
import { levelTimeHeld, levelTimeStep, noteE2ELevelTime } from '@/testing/e2eState'
import { RUN_SECONDS } from '@/levels/pacing'
import { bossWinEndsAt } from '@/levels/bossWin'
import { eventBus } from '@/core/EventBus'
import { recordGhost, recordScore, resetGhostRecording } from '@/combat/ghostTrack.hot'
import { gameTime, setLevelSeconds } from '@/core/gameClock'
import { getPointerState } from '@/input/pointerInput'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { heardCalls } from '@/levels/firstRide'
import { callFollower, levelCalls, type BarkerCall } from '@/levels/barkerCall'

/**
 * Counts down the level; reset when a run starts (`runId`), from the run's `runStartAt` (a Boss Rush stage starts near its
 * boss, #1011), kept through GO, pause and resume. A boss win with nothing left (`run:cleared`, #961) ends it early, after
 * the defeat's hold or the encore (`run:encore`, #2686), and so does a One Chain ride's lost chain (#2566); either way the store's `endRun` hears when play ended.
 * Also the frame that owns the exact level time (`levelSeconds`), the combo game clock (`tickCombo`), the slow-mo (`tickSlowMo`), the run's recordings (`recordGhost`, `recordScore`)
 * and the Barker's Call (#1367): it works out the run's calls (the store's `barkerCalls`) and emits `barker:call` as each one the rider hears begins.
 */
export default function GameTimer() {
  const phase = useGameStore((s) => s.phase)
  const runId = useGameStore((s) => s.runId)

  const elapsed = useRef(0)
  /** The first frame's delta can include the level's load, so counting starts on the second. */
  const running = useRef(false)
  const lastCeiled = useRef(-1)
  /** Level time a boss win ends the run at, or null. */
  const endsAt = useRef<number | null>(null)
  /** Level time of this run's `run:cleared`, or null. */
  const clearedAt = useRef<number | null>(null)
  const nextCall = useRef<((t: number) => BarkerCall | null) | null>(null)

  // A layout effect, so the reset lands in the same commit as the new run and no frame can tick the old run's time.
  useLayoutEffect(() => {
    const { runStartAt, setTimeRemaining, currentLevel, runSeed, firstRide } = useGameStore.getState()
    const barkerCalls = levelCalls(getLevelConfig(currentLevel ?? ''), runSeed, RUN_SECONDS, runStartAt)
    nextCall.current = barkerCalls && callFollower(heardCalls(barkerCalls, firstRide), runStartAt)
    useGameStore.setState({ barkerCalls })
    elapsed.current = runStartAt
    setLevelSeconds(runStartAt)
    running.current = false
    lastCeiled.current = -1
    endsAt.current = null
    clearedAt.current = null
    resetComboRuntime()
    resetSlowMo()
    resetGhostRecording()
    setTimeRemaining(RUN_SECONDS - runStartAt)
  }, [runId])

  useEffect(() => {
    // A boss whose defeat ends the run sends its own hold (`BOSS_KILL_HOLD_SECONDS`, #1498).
    const onCleared = (hold?: unknown) => {
      if (clearedAt.current !== null) return
      clearedAt.current = elapsed.current
      endsAt.current = bossWinEndsAt(elapsed.current, RUN_SECONDS, typeof hold === 'number' ? hold : undefined)
    }
    // The encore (#2686) holds the run open for its prizes, then ends it on their flourish.
    const onEncore = (at: unknown) => {
      endsAt.current = at as number
    }
    eventBus.on('run:cleared', onCleared)
    eventBus.on('run:encore', onEncore)
    return () => {
      eventBus.off('run:cleared', onCleared)
      eventBus.off('run:encore', onEncore)
    }
  }, [])

  // However the run reached results (timer, `endLevel`), the slow-mo must not follow it there.
  useEffect(() => {
    if (phase === 'results') endSlowMo()
  }, [phase])
  // Nor out of the level (Quit to the title).
  useEffect(() => () => endSlowMo(true), [])

  useFrame((_, delta) => {
    // The rendered `phase` lags a store change by a render, so a pause from a DOM event (tab hide) is read live.
    const { phase: livePhase, runId: liveRunId, timeScale, score, shotsFired, runMode, setTimeRemaining, endRun } = useGameStore.getState()
    // A Boss Rush's next stage can start playing at once (under the e2e hook): not on this run's time, before its reset.
    if (phase !== 'playing' || livePhase !== 'playing' || liveRunId !== runId) return
    markStartup('firstPlayingFrame')
    if (timeScale === 0) return
    if (running.current) {
      const step = levelTimeStep(delta)
      if (!levelTimeHeld()) elapsed.current += step * runPace(runMode)
      tickCombo(step)
      tickSlowMo(step)
    } else running.current = true
    setLevelSeconds(elapsed.current)
    noteE2ELevelTime(elapsed.current, runPace(runMode))
    const call = nextCall.current?.(elapsed.current)
    if (call) eventBus.emit('barker:call', call)
    const aim = getPointerState()
    recordGhost(gameTime(), aim.x / window.innerWidth, aim.y / window.innerHeight, shotsFired)
    // Before `setTimeRemaining`, on which the HUD reads the second just begun.
    recordScore(elapsed.current, score)

    const remaining = Math.max(0, RUN_SECONDS - elapsed.current)
    // A whole second of level time, which the waves read, or of the rider's own, which the timer shows (`secondsLeft`).
    const ceiled = Math.ceil(remaining) + Math.ceil(remaining / runPace(runMode))
    if (ceiled !== lastCeiled.current) {
      lastCeiled.current = ceiled
      setTimeRemaining(remaining)
    }

    if (remaining <= 0 || (endsAt.current !== null && elapsed.current >= endsAt.current)) {
      // A boss win ends between whole seconds: the results' "seconds to spare" reads the exact time left.
      setTimeRemaining(remaining)
      endSlowMo()
      endRun(clearedAt.current ?? elapsed.current)
    }
  })

  return null
}
