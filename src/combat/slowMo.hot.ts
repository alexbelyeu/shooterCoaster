/** The one writer of the store's `timeScale` and `frenzy` stage; ticked by `GameTimer` on playing frames, so a pause holds it. */
import { runPace, useGameStore } from '@/store/useGameStore'
import { FRENZY, frenzyStage, slowMoScale } from './comboTiers'
import { isFeedbackHeld } from './hitFeedback'

/** Seconds since each envelope started, at the ride's pace (`tickSlowMo`); Infinity when it isn't running. */
let frenzyT = Infinity
let lastKillT = Infinity
let override: number | null = null

function apply(): void {
  const store = useGameStore.getState()
  // Full Steam (#2652) speeds up the ride alone: a slow-mo is as deep a dip from its pace, and a debug override is exact.
  const pace = override === null && store.phase === 'playing' ? runPace(store.runMode) : 1
  const timeScale = pace * slowMoScale(override, frenzyT, lastKillT)
  const frenzy = frenzyStage(frenzyT)
  if (store.timeScale !== timeScale || store.frenzy !== frenzy) store.setSlowMo(timeScale, frenzy)
}

export function requestSlowMo(kind: 'frenzy' | 'lastKill'): void {
  if (kind === 'frenzy') frenzyT = 0
  else lastKillT = 0
  apply()
}

/** The debug freeze and e2e `setTimeScale`; null hands time back to the envelopes. */
export function setTimeScaleOverride(scale: number | null): void {
  override = scale
  apply()
}

export function timeScaleOverride(): number | null {
  return override
}

/**
 * `delta`: playing seconds. The envelopes run at the run's pace: a slow-mo holds the car back while level time runs on, so on
 * real seconds Full Steam's held it back a third longer and the waves and the boss met it short of where they were laid (#3335).
 */
export function tickSlowMo(delta: number): void {
  const step = delta * runPace(useGameStore.getState().runMode)
  // e2e holdFeedback holds the frenzy deep, flash on, for the screenshot.
  if (frenzyT < FRENZY.durationS && isFeedbackHeld())
    frenzyT = Math.min(Math.max(frenzyT, FRENZY.easeS), FRENZY.durationS - FRENZY.easeS)
  else frenzyT += step
  lastKillT += step
  apply()
}

/** A run ending mid-envelope never reaches another tick; the override survives unless the level unmounts. */
export function endSlowMo(dropOverride = false): void {
  frenzyT = Infinity
  lastKillT = Infinity
  if (dropOverride) override = null
  apply()
}

/** Writes nothing: `startRun` already reset the store. */
export function resetSlowMo(): void {
  frenzyT = Infinity
  lastKillT = Infinity
  override = null
}
