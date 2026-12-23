import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { eventBus } from '@/core/EventBus'
import { SHOWSTOPPER_FIRED_EVENT } from '@/combat/showstopper'
import { useSettingsStore } from '@/store/useSettingsStore'
import { HINT_READ_MS, watchShowstopperHint } from './showstopperHint'

// persist reads `window.localStorage` when the store is created.
vi.hoisted(() => {
  const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  ;(globalThis as { window?: unknown }).window = { localStorage: storage, location: { search: '' } }
})

const seen = () => useSettingsStore.getState().showstopperHintSeen

describe('the Showstopper hint counts as seen (#2410)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useSettingsStore.setState({ showstopperHintSeen: false })
  })
  afterEach(() => void vi.useRealTimers())

  it('once it has been up for its full time', () => {
    const stop = watchShowstopperHint()
    vi.advanceTimersByTime(HINT_READ_MS - 1)
    expect(seen()).toBe(false)
    vi.advanceTimersByTime(1)
    expect(seen()).toBe(true)
    stop()
  })

  it('once the Showstopper is fired', () => {
    const stop = watchShowstopperHint()
    eventBus.emit(SHOWSTOPPER_FIRED_EVENT)
    expect(seen()).toBe(true)
    stop()
  })

  it('not when the run ends or is quit first: the next run gives it its full time again', () => {
    const quit = watchShowstopperHint()
    vi.advanceTimersByTime(HINT_READ_MS - 1)
    quit()
    vi.advanceTimersByTime(HINT_READ_MS)
    eventBus.emit(SHOWSTOPPER_FIRED_EVENT)
    expect(seen()).toBe(false)
    const stop = watchShowstopperHint()
    vi.advanceTimersByTime(HINT_READ_MS - 1)
    expect(seen()).toBe(false)
    vi.advanceTimersByTime(1)
    expect(seen()).toBe(true)
    stop()
  })
})
