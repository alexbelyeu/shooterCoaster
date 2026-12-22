import { useEffect } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { isLevelActive } from '@/store/startPhase'

/** Pauses a run (its intro, its countdown, or a resume countdown); nothing to do outside one. */
export function pauseRun() {
  const { phase, resuming, setPhase } = useGameStore.getState()
  if (isLevelActive(phase) || resuming) setPhase('paused')
}

/** Pauses a run when the tab is hidden or the window loses focus; only the player resumes it. */
export function usePauseOnHidden() {
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') pauseRun()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('blur', pauseRun)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('blur', pauseRun)
    }
  }, [])
}
