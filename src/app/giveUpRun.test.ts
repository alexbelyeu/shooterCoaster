import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { eventBus } from '@/core/EventBus'
import { lazyChunk } from '@/core/staleBuild'
import { useGameStore } from '@/store/useGameStore'
import { giveUpRun, RUN_BROKE_EVENT } from './giveUpRun'

const broke = vi.fn()
const failedChunk = () => lazyChunk(() => Promise.reject(new TypeError('Failed to fetch')))().catch((err: unknown) => err)

beforeEach(() => {
  vi.stubGlobal('window', { location: { search: '' } })
  broke.mockClear()
  eventBus.on(RUN_BROKE_EVENT, broke)
  useGameStore.getState().startRun('level1')
})
afterEach(() => {
  eventBus.off(RUN_BROKE_EVENT, broke)
  vi.unstubAllGlobals()
})

it('keeps the loading screen up for a failed chunk, reported once however many places meet it (#2990)', async () => {
  giveUpRun(await failedChunk())
  giveUpRun(await failedChunk())
  expect(useGameStore.getState()).toMatchObject({ phase: 'loading', downloadFailed: true })
  expect(broke.mock.calls).toEqual([['chunk']])

  useGameStore.getState().startRun('level1')
  expect(useGameStore.getState().downloadFailed).toBe(false)
})

it('goes back to the title for a chunk that failed later in the run, or code that threw', async () => {
  useGameStore.setState({ phase: 'playing' })
  giveUpRun(await failedChunk())
  expect(useGameStore.getState()).toMatchObject({ phase: 'title', downloadFailed: false })

  useGameStore.getState().startRun('level1')
  giveUpRun(new Error('boom'))
  expect(useGameStore.getState()).toMatchObject({ phase: 'title', downloadFailed: false })
  expect(broke.mock.calls).toEqual([['chunk'], ['error']])
})
