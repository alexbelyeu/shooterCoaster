import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useGameStore } from '@/store/useGameStore'
import { reloadIntoRide, startLeftRide } from './rideAgain'

const reload = vi.fn()

beforeEach(() => {
  const kept = new Map<string, string>()
  vi.stubGlobal('window', {
    location: { search: '', reload },
    sessionStorage: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

it('starts the run a reload left again, once, as it was', () => {
  const mode = { mode: 'daily', dateKey: '2026-12-21' } as const
  useGameStore.getState().startRun('level2', { mode, seed: 7, from: 'title' })
  reloadIntoRide()
  expect(reload).toHaveBeenCalled()

  useGameStore.setState(useGameStore.getInitialState())
  startLeftRide()
  expect(useGameStore.getState()).toMatchObject({ phase: 'loading', currentLevel: 'level2', runMode: mode, runSeed: 7, runFrom: 'title' })

  useGameStore.setState(useGameStore.getInitialState())
  startLeftRide()
  expect(useGameStore.getState().phase).toBe('title')
})

it('comes back on the title when no run was going', () => {
  useGameStore.setState({ phase: 'title', currentLevel: 'level2' })
  reloadIntoRide()
  startLeftRide()
  expect(useGameStore.getState().phase).toBe('title')
})
