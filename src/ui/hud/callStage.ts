import { useLayoutEffect } from 'react'
import { useGameStore } from '@/store/useGameStore'

/** What the HUD can call out, a bit each, the most worth reading first. */
export const SHOWSTOPPER_CALL = 1
export const FRENZY_CALL = 2
export const WAVE_CARD_CALL = 4
export const WAVE_LINE_CALL = 8
export const MILESTONE_CALL = 16
export const BARKER_CALL_UP = 32

/**
 * Whether `call` has no room among those `up`. On every ride the Showstopper's how-to line is up alone (#3267), and a milestone
 * gives way to the Frenzy card, which hangs where it is called (#2985). A first ride (#2966) has two calls at most.
 */
export function callRefused(call: number, up: number, firstRide: boolean): boolean {
  const underFrenzy = up & FRENZY_CALL ? MILESTONE_CALL : 0
  if (call === underFrenzy || up & ~call & SHOWSTOPPER_CALL) return true
  if (!firstRide) return false
  const before = up & ~underFrenzy & (call - 1)
  // `n & (n - 1)` is 0 with one bit set or none.
  return (before & (before - 1)) > 0
}

/** Tells the HUD a call is up; true while there is no room for it. */
export function useCallRefused(call: number, up: boolean): boolean {
  const firstRide = useGameStore((s) => s.firstRide)
  const callsUp = useGameStore((s) => s.callsUp)
  // A layout effect, so what the call outranks is gone before this one is painted.
  useLayoutEffect(() => {
    if (!up) return
    const flip = () => {
      useGameStore.setState((s) => ({ callsUp: s.callsUp ^ call }))
    }
    flip()
    return flip
  }, [call, up])
  return up && callRefused(call, callsUp, firstRide)
}
