import { useLayoutEffect } from 'react'
import { create } from 'zustand'
import { useGameStore } from '@/store/useGameStore'

/** What the HUD can call out, the most worth reading first. */
const CALLS = ['showstopper', 'frenzy', 'waveCard', 'waveLine', 'milestone', 'barker'] as const
export type HudCall = (typeof CALLS)[number]

const MOST_AT_ONCE = 2

/** Of the calls that are up, those a first ride shows (#2966): the Showstopper's how-to line alone, else the first two. */
export function callsShown(up: readonly HudCall[]): readonly HudCall[] {
  if (up.includes('showstopper')) return ['showstopper']
  return CALLS.filter((call) => up.includes(call)).slice(0, MOST_AT_ONCE)
}

const useCallsUp = create<{ up: readonly HudCall[] }>(() => ({ up: [] }))

/** Tells the HUD a call is up; true while a first ride has no room for it. Every other ride shows them all. */
export function useCallRefused(call: HudCall, up: boolean): boolean {
  const counted = useGameStore((s) => s.firstRide) && up
  // A layout effect, so a call with no room is taken down before it is ever painted.
  useLayoutEffect(() => {
    if (!counted) return
    useCallsUp.setState((s) => ({ up: [...s.up, call] }))
    return () => useCallsUp.setState((s) => ({ up: s.up.filter((c) => c !== call) }))
  }, [call, counted])
  return useCallsUp((s) => counted && s.up.includes(call) && !callsShown(s.up).includes(call))
}
