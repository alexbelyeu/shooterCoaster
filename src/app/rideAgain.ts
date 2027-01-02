/**
 * A reload that comes back to the ride it left (#2254). A stalled chunk can't be asked for again from the same page (the
 * browser hands every `import()` of it the request already hanging), and a lost WebGL context takes the scene with it,
 * so Try again and Reload start from a new page: the run is left in sessionStorage and `main.tsx` starts it again.
 */
import { getLevelConfig } from '@/levels/LevelRegistry'
import { posterPlayPressed } from '@/app/poster'
import { isInRun } from '@/store/startPhase'
import { useGameStore, type StartRunOptions } from '@/store/useGameStore'

const RIDE_KEY = 'shootercoaster-ride-again'
const PRESS_KEY = 'shootercoaster-play-pressed'

/** The title's two ways into a ride: PLAY, and past a shared link's dare. */
export type PlayPress = 'play' | 'skipDare'

const pressListeners = new Set<() => void>()

/** Calls `listener` as PLAY is pressed on the title; returns the unsubscribe. */
export function onPlayPress(listener: () => void): () => void {
  pressListeners.add(listener)
  return () => void pressListeners.delete(listener)
}

/** Kept until the ride has started: a failed chunk can reload the title under the press (`staleReload.ts`, #3357). */
export function keepPlayPress(press: PlayPress): void {
  try {
    window.sessionStorage.setItem(PRESS_KEY, press)
  } catch {
    // No storage: staleReload doesn't reload without it either.
  }
  for (const listener of pressListeners) listener()
}

/** PLAY has been pressed and its ride has not started yet (#3377). */
export function playPressWaiting(): boolean {
  if (posterPlayPressed()) return true
  try {
    return window.sessionStorage.getItem(PRESS_KEY) !== null
  } catch {
    return false
  }
}

/** The press a reload cut off, if any, and forgets it. */
export function takePlayPress(): PlayPress | null {
  try {
    const press = window.sessionStorage.getItem(PRESS_KEY)
    window.sessionStorage.removeItem(PRESS_KEY)
    return press === 'play' || press === 'skipDare' ? press : null
  } catch {
    return null
  }
}

/** Reloads the page, back into the current run if there is one (from its start), else on the title. */
export function reloadIntoRide(): void {
  const { phase, currentLevel: levelId, runMode: mode, runSeed: seed, runFrom: from, runVariant: variant, skipIntro: replay } = useGameStore.getState()
  if (isInRun(phase) && levelId) {
    const options: StartRunOptions = { mode, seed, from, variant, replay }
    try {
      window.sessionStorage.setItem(RIDE_KEY, JSON.stringify({ levelId, options }))
    } catch {
      // No storage: the page comes back on the title.
    }
  }
  window.location.reload()
}

/** The run a reload left, started once. */
export function startLeftRide(): void {
  try {
    const left = window.sessionStorage.getItem(RIDE_KEY)
    if (left === null) return
    window.sessionStorage.removeItem(RIDE_KEY)
    const { levelId, options } = JSON.parse(left) as { levelId: string; options: StartRunOptions }
    if (getLevelConfig(levelId)) useGameStore.getState().startRun(levelId, options)
  } catch {
    // No storage, or not ours to read: the title.
  }
}
