import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DARE_RULES } from '@/levels/dailyRules'
import { comboTime, gameTime } from '@/core/gameClock'
import { runPace, secondsLeft, useGameStore } from '@/store/useGameStore'
import type { RunMode } from '@/types/game'
import { resetComboRuntime, tickCombo } from './comboRuntime.hot'
import { FRENZY, LAST_KILL } from './comboTiers'
import { endSlowMo, requestSlowMo, resetSlowMo, setTimeScaleOverride, tickSlowMo, timeScaleOverride } from './slowMo.hot'

// zustand's persist wants window.localStorage; a bare in-memory one is enough here.
vi.hoisted(() => {
  const data = new Map<string, string>()
  ;(globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  }
})

const initial = useGameStore.getState()
const store = () => useGameStore.getState()
const holdFeedback = (on: boolean) => Object.assign(window, { __SC_TEST__: { holdFeedback: on } })

beforeEach(() => {
  useGameStore.setState(initial, true)
  resetSlowMo()
  Reflect.deleteProperty(window, '__SC_TEST__')
})

describe('frenzy envelope', () => {
  it('eases down, holds, fades its flash out over the ease back and ends at exactly 1', () => {
    requestSlowMo('frenzy')
    expect(store()).toMatchObject({ timeScale: 1, frenzy: 'on' })
    tickSlowMo(FRENZY.durationS / 2)
    expect(store().timeScale).toBeCloseTo(FRENZY.timeScale)
    expect(store().frenzy).toBe('on')
    tickSlowMo(FRENZY.durationS / 2 - FRENZY.easeS / 2)
    expect(store().frenzy).toBe('out')
    tickSlowMo(FRENZY.easeS)
    expect(store()).toMatchObject({ timeScale: 1, frenzy: 'off' })
  })

  it('holds deep, flash on, under e2e holdFeedback', () => {
    holdFeedback(true)
    requestSlowMo('frenzy')
    for (let i = 0; i < 10; i++) tickSlowMo(1)
    expect(store()).toMatchObject({ timeScale: FRENZY.timeScale, frenzy: 'on' })
    holdFeedback(false)
    tickSlowMo(FRENZY.durationS)
    expect(store()).toMatchObject({ timeScale: 1, frenzy: 'off' })
  })
})

describe('last-kill slow-mo', () => {
  it('drops to its scale at once and hands back 1 after its real seconds', () => {
    requestSlowMo('lastKill')
    expect(store().timeScale).toBe(LAST_KILL.timeScale)
    tickSlowMo(LAST_KILL.durationS - 0.01)
    expect(store().timeScale).toBe(LAST_KILL.timeScale)
    tickSlowMo(0.02)
    expect(store().timeScale).toBe(1)
  })

  it('beats a running frenzy, which carries on underneath', () => {
    requestSlowMo('frenzy')
    tickSlowMo(0.5)
    requestSlowMo('lastKill')
    expect(store()).toMatchObject({ timeScale: LAST_KILL.timeScale, frenzy: 'on' })
    tickSlowMo(LAST_KILL.durationS)
    expect(store()).toMatchObject({ timeScale: 1, frenzy: 'off' })
  })
})

describe('override (debug freeze, e2e setTimeScale)', () => {
  it('beats every envelope until cleared', () => {
    requestSlowMo('frenzy')
    requestSlowMo('lastKill')
    setTimeScaleOverride(0)
    expect(store().timeScale).toBe(0)
    expect(timeScaleOverride()).toBe(0)
    setTimeScaleOverride(null)
    expect(store().timeScale).toBe(LAST_KILL.timeScale)
  })

  it('survives endSlowMo, not endSlowMo(true) or a new run', () => {
    setTimeScaleOverride(0.25)
    endSlowMo()
    expect(store().timeScale).toBe(0.25)
    endSlowMo(true)
    expect(store().timeScale).toBe(1)
    setTimeScaleOverride(0)
    resetSlowMo()
    expect(timeScaleOverride()).toBeNull()
  })
})

describe('Full Steam (#2652)', () => {
  const rule = DARE_RULES.find((r) => r.id === 'fullSteam')!

  it('rides a third faster while playing, dips as deep from there, and hands back 1 at the countdown and the results', () => {
    store().startRun('level1', { mode: { mode: 'campaign', rule } })
    setTimeScaleOverride(null)
    expect(store().timeScale).toBe(1)
    store().setPhase('playing')
    tickSlowMo(0.1)
    expect(store().timeScale).toBe(4 / 3)
    requestSlowMo('frenzy')
    tickSlowMo(FRENZY.durationS / 2)
    expect(store().timeScale).toBeCloseTo((4 / 3) * FRENZY.timeScale)
    setTimeScaleOverride(0.5)
    expect(store().timeScale).toBe(0.5)
    setTimeScaleOverride(null)
    store().setPhase('results')
    endSlowMo()
    expect(store().timeScale).toBe(1)
  })

  it('holds the car back for as many level seconds as the plain ride, so the waves meet it where they were laid (#3335)', () => {
    const DT = 1 / 120
    const heldBack = (mode: RunMode) => {
      store().startRun('level1', { mode })
      store().setPhase('playing')
      resetSlowMo()
      resetComboRuntime()
      const pace = runPace(mode)
      let level = 0
      let starts = 0
      for (; level < 30; level += DT * pace) {
        // The chain is dropped and back at 5x every other frame: a frenzy comes as often as its cooldown lets one.
        const frenzied = store().frenzy
        const frame = Math.round(level / (DT * pace))
        useGameStore.setState({ combo: { ...store().combo, count: frame % 2 ? 50 : 0, lastKillTime: comboTime() } })
        tickCombo(DT)
        if (frenzied === 'off' && store().frenzy === 'on') starts++
        tickSlowMo(DT)
      }
      return { lag: level - gameTime(), starts }
    }
    const plain = heldBack({ mode: 'campaign' })
    const steam = heldBack({ mode: 'campaign', rule })
    expect(plain.starts).toBe(3)
    expect(steam.starts).toBe(plain.starts)
    expect(plain.lag).toBeGreaterThan(1)
    expect(Math.abs(steam.lag - plain.lag)).toBeLessThan(0.05)
  })

  it('counts 60 seconds of level time as the 45 its rider has', () => {
    const mode = { mode: 'campaign', rule } as const
    expect([60, 58.67, 1, 0].map((t) => secondsLeft(t, mode))).toEqual([45, 45, 1, 0])
    expect([60, 58.67, 1, 0].map((t) => secondsLeft(t, { mode: 'campaign' }))).toEqual([60, 59, 1, 0])
  })
})

describe('run end', () => {
  it('endSlowMo hands back exactly 1 and clears the flash mid-envelope', () => {
    requestSlowMo('frenzy')
    requestSlowMo('lastKill')
    tickSlowMo(0.5)
    endSlowMo()
    expect(store()).toMatchObject({ timeScale: 1, frenzy: 'off' })
  })

  it('startRun resets the store side', () => {
    requestSlowMo('frenzy')
    tickSlowMo(0.5)
    store().startRun('level1', { seed: 1 })
    expect(store()).toMatchObject({ timeScale: 1, frenzy: 'off' })
  })
})
