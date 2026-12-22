import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { breakCombo, resetComboRuntime, tickCombo } from './comboRuntime.hot'
import { COMBO_MILESTONE_EVENT, milestoneAt, milestoneCall, milestoneRank, milestoneReached } from './comboMilestones'

describe('milestones', () => {
  it('are 25, 50, 75, 100, then every 50', () => {
    const calls = []
    for (let n = 1; n <= 260; n++) if (milestoneReached(n - 1, n)) calls.push(n)
    expect(calls).toEqual([25, 50, 75, 100, 150, 200, 250])
  })

  it('a link that jumps past one still reaches it, and one that jumps several reaches the highest', () => {
    expect(milestoneReached(23, 27)).toBe(25)
    expect(milestoneReached(24, 80)).toBe(75)
    expect(milestoneReached(99, 210)).toBe(200)
    expect(milestoneReached(25, 49)).toBe(0)
  })

  it('a lost chain reaches none', () => {
    expect(milestoneReached(90, 1)).toBe(0)
  })

  it('name the last one reached and dress the meter a step at a time', () => {
    expect([0, 24, 25, 74, 99, 100, 149, 150].map(milestoneAt)).toEqual([0, 0, 25, 50, 75, 100, 100, 150])
    expect([0, 24, 25, 50, 75, 100, 300].map(milestoneRank)).toEqual([0, 0, 1, 2, 3, 4, 4])
  })

  it('each call says its number', () => {
    for (const m of [25, 50, 75, 100, 150, 200]) expect(milestoneCall(m)).toContain(String(m))
  })
})

describe('the store calls them', () => {
  const called = vi.fn()
  const store = () => useGameStore.getState()

  beforeEach(() => {
    called.mockClear()
    eventBus.on(COMBO_MILESTONE_EVENT, called)
    store().startRun('level1')
    resetComboRuntime()
  })
  afterEach(() => eventBus.off(COMBO_MILESTONE_EVENT, called))

  const links = (n: number) => {
    for (let i = 0; i < n; i++) store().registerKill()
  }

  it('once each in a chain, on kills and charging hits alike', () => {
    links(24)
    expect(called).not.toHaveBeenCalled()
    store().registerChainHit()
    links(30)
    store().keepChain()
    expect(called.mock.calls).toEqual([[25], [50]])
  })

  it('again after a lost chain, whether it was broken or its window ran out', () => {
    links(30)
    breakCombo()
    links(25)
    tickCombo(5)
    links(25)
    expect(called.mock.calls).toEqual([[25], [25], [25]])
  })

  it('not on the link that restarts a lapsed chain', () => {
    links(24)
    useGameStore.setState((s) => ({ combo: { ...s.combo, lastKillTime: -10 } }))
    links(1)
    expect(store().combo.count).toBe(1)
    expect(called).not.toHaveBeenCalled()
  })
})
