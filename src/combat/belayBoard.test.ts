import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { BELAY } from './belay'
import { claimClimber, registerClimber, releaseHunt, shootHunt, steerHunt, unregisterClimber, type BelayClimber } from './belayBoard'
import { BELAY_WHIPPER_EVENT } from './belayEvent'

// zustand's persist wants window.localStorage; and e2eState reads the URL.
vi.hoisted(() => {
  ;(globalThis as { window?: unknown }).window = { location: { search: '' }, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }
})

const CHAIN = 41
const store = () => useGameStore.getState()
const whipped = vi.fn()
let climber: BelayClimber
let run = 0

const newRun = () => useGameStore.setState({ runId: ++run, whippers: 0, combo: { ...store().combo, count: CHAIN } })

/** A rat on the floor claims a fresh climber and, unless `shot`, reaches them. */
function hunt(shot = false) {
  climber = registerClimber('climber', null)
  Object.assign(climber, { x: 0, y: 0, z: 0, free: true, inView: true })
  const h = claimClimber('rat', { x: 100, y: 0, z: 0 }, null, 0)!
  if (shot) shootHunt('rat', 1)
  else steerHunt(h, BELAY.maxS)
  releaseHunt('rat')
  unregisterClimber(climber)
}

describe("the run's first whipper warns (#3199)", () => {
  beforeEach(() => {
    newRun()
    whipped.mockClear()
    eventBus.on(BELAY_WHIPPER_EVENT, whipped)
  })
  afterEach(() => eventBus.off(BELAY_WHIPPER_EVENT, whipped))

  it('keeps the chain while the climber still falls, and the second breaks it', () => {
    hunt()
    expect(climber.whippedAt).toBe(BELAY.maxS)
    expect(whipped).toHaveBeenCalledOnce()
    expect(store().whippers).toBe(1)
    expect(store().combo.count).toBe(CHAIN)
    hunt()
    expect(whipped).toHaveBeenCalledTimes(2)
    expect(store().combo.count).toBe(0)
  })

  it('warns again in a new run', () => {
    hunt()
    newRun()
    hunt()
    expect(store().combo.count).toBe(CHAIN)
  })

  it('a climber saved in between uses up no warning', () => {
    hunt(true)
    hunt()
    expect(store().combo.count).toBe(CHAIN)
  })
})
