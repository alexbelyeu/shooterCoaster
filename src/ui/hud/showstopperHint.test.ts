import { beforeEach, describe, expect, it, vi } from 'vitest'
import { eventBus } from '@/core/EventBus'
import { SHOWSTOPPER_FIRED_EVENT } from '@/combat/showstopper'
import { useSettingsStore } from '@/store/useSettingsStore'
import { ENTRANCE_MS, entranceLeftMs, hintMoment, hintUp, watchShowstopperFired } from './showstopperHint'

// persist reads `window.localStorage` when the store is created; this save's line ran its four seconds before #3267.
vi.hoisted(() => {
  const save = JSON.stringify({ state: { showstopperHintSeen: true, ghost: false }, version: 0 })
  const storage = { getItem: () => save, setItem: () => {}, removeItem: () => {} }
  ;(globalThis as { window?: unknown }).window = { localStorage: storage, location: { search: '' } }
})

const fired = () => useSettingsStore.getState().showstopperFired

it("doesn't take the old timer's `showstopperHintSeen` for a Showstopper fired", () => {
  expect(useSettingsStore.getState().ghost).toBe(false)
  expect(fired()).toBe(false)
})

describe('the Showstopper hint counts as learned (#3267)', () => {
  beforeEach(() => useSettingsStore.setState({ showstopperFired: false }))

  it('only once a Showstopper is fired', () => {
    const stop = watchShowstopperFired()
    expect(fired()).toBe(false)
    eventBus.emit(SHOWSTOPPER_FIRED_EVENT)
    expect(fired()).toBe(true)
    stop()
  })

  it('not from a ride that is over', () => {
    watchShowstopperFired()()
    eventBus.emit(SHOWSTOPPER_FIRED_EVENT)
    expect(fired()).toBe(false)
  })
})

describe('the Showstopper hint is up', () => {
  const loaded = hintMoment(true, false)
  const withBoss = hintMoment(true, true)

  it('when one loads, and once more for the boss with it unfired', () => {
    expect(hintUp(false, hintMoment(false, false), 0)).toBe(false)
    expect(hintUp(false, loaded, 0)).toBe(true)
    expect(hintUp(false, loaded, loaded)).toBe(false)
    expect(hintUp(false, withBoss, loaded)).toBe(true)
    expect(hintUp(false, withBoss, withBoss)).toBe(false)
  })

  it('once for one loaded during the boss, and not for a boss with none loaded', () => {
    expect(hintUp(false, hintMoment(false, true), 0)).toBe(false)
    expect(hintUp(false, withBoss, 0)).toBe(true)
    expect(hintUp(false, withBoss, withBoss)).toBe(false)
  })

  it('never for a player who has fired one', () => {
    for (const moment of [loaded, withBoss]) expect(hintUp(true, moment, 0)).toBe(false)
  })
})

describe("the boss's entrance keeps the line down (#3296)", () => {
  it('for three seconds from his arrival', () => {
    expect(ENTRANCE_MS).toBe(3000)
    expect(entranceLeftMs(40, 40)).toBe(3000)
    expect(entranceLeftMs(40, 42)).toBe(1000)
    expect(entranceLeftMs(40, 43)).toBe(0)
  })

  it('not before he comes, nor again when a pause brings the HUD back later in the fight', () => {
    expect(entranceLeftMs(null, 40)).toBe(0)
    expect(entranceLeftMs(40, 55)).toBe(0)
  })
})
