import { useLayoutEffect } from 'react'
import { useGameStore } from '@/store/useGameStore'

/** What the HUD can call out, a bit each, the most worth reading first. */
export const SHOWSTOPPER_CALL = 1
export const FRENZY_CALL = 2
export const WAVE_CARD_CALL = 4
export const WAVE_LINE_CALL = 8
export const MILESTONE_CALL = 16
export const BARKER_CALL_UP = 32

/** Whether a first ride has no room for `call` among those `up` (#2966): the Showstopper's how-to line is alone, any other has at most one before it. */
export function callRefused(call: number, up: number): boolean {
  const before = up & (call - 1)
  // `n & (n - 1)` is 0 with one bit set or none.
  return (before & (SHOWSTOPPER_CALL | (before - 1))) > 0
}

/** Tells the HUD a call is up; true while a first ride has no room for it. Every other ride shows them all. */
export function useCallRefused(call: number, up: boolean): boolean {
  const counted = useGameStore((s) => s.firstRide) && up
  const callsUp = useGameStore((s) => s.callsUp)
  // A layout effect, so what the call outranks is gone before this one is painted.
  useLayoutEffect(() => {
    if (!counted) return
    const flip = () => {
      useGameStore.setState((s) => ({ callsUp: s.callsUp ^ call }))
    }
    flip()
    return flip
  }, [call, counted])
  return counted && callRefused(call, callsUp)
}
