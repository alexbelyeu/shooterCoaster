import { useEffect, useRef } from 'react'
import { useGameStore } from '@/store/useGameStore'
import { bindings, matchesKey } from '@/input/bindings'

/**
 * A mode's results (the Boss Rush's, the Grand Tour's): Enter or the replay key rides the mode again from its start, Esc
 * goes to the levels. Returns the buttons' `leave`, which acts once.
 */
export function useModeResultsKeys(): (to: 'replay' | 'levels') => void {
  const left = useRef(false)

  function leave(to: 'replay' | 'levels') {
    if (left.current) return
    left.current = true
    const store = useGameStore.getState()
    if (to === 'replay') store.restartRun('results')
    else store.setPhase('levelSelect')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      const target = e.target instanceof Element ? e.target : null
      if (e.key === 'Enter' && target?.closest('.results-screen button')) return
      // Handled keys are marked so the mute key, if it shares one after a rebind, doesn't also fire.
      const to = e.key === 'Enter' || matchesKey(bindings(), 'replay', e.key) ? 'replay' : e.key === 'Escape' ? 'levels' : null
      if (!to) return
      e.preventDefault()
      leave(to)
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [])

  return leave
}
