import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { BOSS_RUSH, GRAND_TOUR, useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { comboTime, gameTime, setLevelSeconds } from '@/core/gameClock'
import { processHit, registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget } from './CollisionManager'
import { hitBystander } from './bystanderHit'
import { FRENZY } from './comboTiers'
import { hazardHit } from './hazardHits'
import { COMBO_HOLD, COMBO_LAPSES, breakCombo, resetComboRuntime, tickCombo } from './comboRuntime.hot'
import { resetSlowMo, setTimeScaleOverride, tickSlowMo } from './slowMo.hot'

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
const broken = vi.fn()
const frenzy = vi.fn()

/** One playing frame, as `GameTimer` runs it. */
function tick(delta: number) {
  tickCombo(delta)
  tickSlowMo(delta)
}

function kills(n: number, gapS = 0.1) {
  for (let i = 0; i < n; i++) {
    store().registerKill()
    tick(gapS)
  }
}

beforeEach(() => {
  useGameStore.setState(initial, true)
  resetComboRuntime()
  resetSlowMo()
  eventBus.on('combo:broken', broken)
  eventBus.on('combo:frenzy', frenzy)
})
afterEach(() => {
  eventBus.off('combo:broken', broken)
  eventBus.off('combo:frenzy', frenzy)
  broken.mockReset()
  frenzy.mockReset()
})

describe('game clock', () => {
  it('advances by delta × timeScale', () => {
    tick(1)
    setTimeScaleOverride(0.5)
    tick(1)
    expect(gameTime()).toBeCloseTo(1.5)
  })

  it('slow-mo stretches the window in real time', () => {
    kills(1)
    setTimeScaleOverride(0.35)
    tick(3)
    store().registerKill()
    expect(store().combo.count).toBe(2)
  })
})

describe('combo break', () => {
  it('lapses the chain once its window passes, and reports a 2×+ chain', () => {
    kills(5)
    tick(1.0)
    expect(store().combo.count).toBe(5)
    tick(1.0)
    expect(store().combo).toEqual({ count: 0, multiplier: 1, lastKillTime: 0 })
    expect(broken).toHaveBeenCalledOnce()
    expect(broken.mock.calls[0][0]).toMatchObject({ count: 5, tier: 1 })
  })

  it('a 1× chain lapses quietly', () => {
    kills(3)
    tick(3)
    expect(store().combo.count).toBe(0)
    expect(broken).not.toHaveBeenCalled()
  })
})

describe('boss fight (#2170)', () => {
  it("open weak point hits carry a 5× chain through a fight many windows long; a hit after it lapsed doesn't revive it", () => {
    kills(16)
    for (let i = 0; i < 40; i++) {
      store().keepChain()
      tick(0.4)
    }
    expect(store().combo.count).toBe(16)
    expect(broken).not.toHaveBeenCalled()
    tick(1.5)
    store().keepChain()
    expect(store().combo.count).toBe(0)
  })

  it('counts a lapse for the e2e hook, never a break by a hazard', () => {
    const before = COMBO_LAPSES.count
    kills(5)
    breakCombo()
    kills(5)
    tick(2)
    expect(COMBO_LAPSES.count).toBe(before + 1)
    expect(broken).toHaveBeenCalledTimes(2)
  })
})

describe('One Chain (#2566)', () => {
  const chainLostAt = () => store().chainLostAt
  const ride = () => store().startRun('level1', { mode: { mode: 'campaign', rule: { id: 'oneChain', line: '', oneChain: true } } })

  it('ends at the first ×2 chain that lapses, never at a shorter one', () => {
    ride()
    setLevelSeconds(5)
    kills(3)
    tick(2)
    expect(store().combo.count).toBe(0)
    expect(chainLostAt()).toBeNull()
    kills(4)
    setLevelSeconds(23.4)
    tick(1.8)
    expect(chainLostAt()).toBe(23.4)
    setLevelSeconds(24.9)
    kills(4)
    breakCombo(true)
    expect(chainLostAt()).toBe(23.4)
    store().restartRun('results')
    expect(chainLostAt()).toBeNull()
  })

  it('rides on past a hazard, and ends on a shot bystander', () => {
    ride()
    kills(5)
    breakCombo()
    expect(chainLostAt()).toBeNull()
    kills(5)
    hitBystander('b', 'climber', new THREE.Vector3())
    expect(chainLostAt()).not.toBeNull()
  })

  it('is no other ride', () => {
    store().startRun('level1')
    kills(5)
    tick(2)
    expect(chainLostAt()).toBeNull()
  })
})

describe('set piece (#2255)', () => {
  afterEach(() => unregisterCollisionTarget('prop'))

  /** A prop that takes `working` hits, then is spent. */
  const prop = (working: number) =>
    registerCollisionTarget({ id: 'prop', kind: 'prop', drawnBy: null, getPosition: () => new THREE.Vector3(), radiusSq: 1, onHit: () => working-- > 0 })

  it('hits that work a prop carry a chain past its window, with no link added', () => {
    const target = prop(5)
    kills(16)
    for (let i = 0; i < 5; i++) {
      processHit(target)
      tick(0.4)
    }
    expect(store().combo.count).toBe(16)
    expect(broken).not.toHaveBeenCalled()
  })

  it("a working hit doesn't revive a lapsed chain", () => {
    const target = prop(1)
    kills(5)
    tick(2)
    processHit(target)
    expect(store().combo).toEqual({ count: 0, multiplier: 1, lastKillTime: 0 })
  })

  it("holding fire on a spent prop doesn't hold the chain", () => {
    const target = prop(1)
    kills(5)
    for (let i = 0; i < 20; i++) {
      processHit(target)
      tick(0.1)
    }
    expect(store().combo.count).toBe(0)
    expect(broken).toHaveBeenCalledOnce()
  })
})

describe('a hit that lands (#3050)', () => {
  afterEach(() => unregisterCollisionTarget('t'))

  const at = { id: 't', getPosition: () => new THREE.Vector3(), radiusSq: 1 }
  /** Hits `target` ten times over 4 s, longer than a 16 chain's window. */
  const fireAt = (target: CollisionTarget) => {
    for (let i = 0; i < 10; i++) {
      processHit(target)
      tick(0.4)
    }
  }

  it('an enemy or boss projectile that takes hit after hit carries a chain, with no link added', () => {
    const target = registerCollisionTarget({ ...at, drawnBy: null, onHit: () => {} })
    kills(16)
    fireAt(target)
    expect(store().combo.count).toBe(16)
    expect(broken).not.toHaveBeenCalled()
  })

  it('never revives a lapsed chain', () => {
    const target = registerCollisionTarget({ ...at, drawnBy: null, onHit: () => {} })
    kills(5)
    tick(2)
    processHit(target)
    expect(store().combo).toEqual({ count: 0, multiplier: 1, lastKillTime: 0 })
  })

  it('a kill adds its one link, and so does a charging jelly (#2073)', () => {
    kills(5)
    processHit(registerCollisionTarget({ ...at, drawnBy: null, onHit: () => store().registerKill() }))
    expect(store().combo.count).toBe(6)
    processHit(registerCollisionTarget({ ...at, drawnBy: null, onHit: () => store().registerChainHit() }))
    expect(store().combo.count).toBe(7)
  })

  it.each(['bystander', 'decoy', 'shield'] as const)("a %s doesn't hold it", (kind) => {
    const target = registerCollisionTarget({ ...at, kind, onHit: () => {} })
    kills(16)
    fireAt(target)
    expect(store().combo.count).toBe(0)
  })

  it('a shattered ice statue restarts the window, adds no link and never revives a lapsed chain (#3071)', () => {
    const shatter = () => processHit(registerCollisionTarget({ ...at, kind: 'statue', drawnBy: null, onHit: () => unregisterCollisionTarget('t') }))
    kills(5)
    tick(1.2)
    shatter()
    tick(1.2)
    expect(store().combo.count).toBe(5)
    tick(1)
    expect(store().combo.count).toBe(0)
    shatter()
    expect(store().combo).toEqual({ count: 0, multiplier: 1, lastKillTime: 0 })
  })

  it.each(['pickup', 'switch', 'bonus'] as const)("nor does a %s's hit", (kind) => {
    const target = registerCollisionTarget({ ...at, kind, drawnBy: null, onHit: () => {} })
    kills(16)
    fireAt(target)
    expect(store().combo.count).toBe(0)
  })
})

describe('boss arrival (#2128)', () => {
  it('a chain survives a boss arrival longer than its window, and the window then runs on from where it stood', () => {
    kills(5)
    COMBO_HOLD.boss = true
    for (let i = 0; i < 60; i++) tick(0.1)
    expect(store().combo.count).toBe(5)
    expect(gameTime() - comboTime()).toBeCloseTo(6)
    COMBO_HOLD.boss = false
    tick(1.5)
    expect(store().combo.count).toBe(5)
    tick(0.3)
    expect(store().combo.count).toBe(0)
    expect(broken).toHaveBeenCalledOnce()
  })

  it('a kill during the arrival still chains', () => {
    kills(5)
    COMBO_HOLD.boss = true
    tick(4)
    store().registerKill()
    expect(store().combo.count).toBe(6)
  })

  it('still breaks on the same gap once the boss is open to shots', () => {
    kills(5)
    COMBO_HOLD.boss = true
    tick(0.5)
    COMBO_HOLD.boss = false
    tick(3.5)
    expect(store().combo.count).toBe(0)
    expect(broken.mock.calls[0][0]).toMatchObject({ count: 5, tier: 1 })
  })

  it('a new run starts unheld', () => {
    COMBO_HOLD.boss = true
    resetComboRuntime()
    expect(COMBO_HOLD.boss).toBe(false)
  })
})

describe("a hazard's first hit warns (#3091)", () => {
  let run = 0
  const newRun = () => useGameStore.setState({ runId: ++run })
  beforeEach(newRun)

  it('leaves the chain; the second of its kind breaks it', () => {
    kills(5)
    hazardHit('drake')
    expect(store().combo.count).toBe(5)
    hazardHit('drake')
    expect(store().combo.count).toBe(0)
    expect(broken).toHaveBeenCalledOnce()
  })

  it('counts each kind apart', () => {
    kills(5)
    hazardHit('drake')
    hazardHit('surge')
    expect(store().combo.count).toBe(5)
    hazardHit('surge')
    expect(store().combo.count).toBe(0)
  })

  it('warns again in a new run', () => {
    hazardHit('snowman')
    newRun()
    kills(5)
    hazardHit('snowman')
    expect(store().combo.count).toBe(5)
  })
})

describe('boss defeat (#2253)', () => {
  it('holds the chain for the rest of the run, and a later kill still links', () => {
    kills(5)
    COMBO_HOLD.won = true
    for (let i = 0; i < 100; i++) tick(0.1)
    expect(store().combo.count).toBe(5)
    store().registerKill()
    expect(store().combo.count).toBe(6)
    expect(broken).not.toHaveBeenCalled()
  })

  it('lapses as ever before it', () => {
    kills(5)
    tick(2)
    expect(store().combo.count).toBe(0)
    expect(broken).toHaveBeenCalledOnce()
  })

  it('a bystander hit after it still breaks the chain', () => {
    kills(5)
    COMBO_HOLD.won = true
    breakCombo()
    expect(store().combo.count).toBe(0)
    expect(broken).toHaveBeenCalledOnce()
  })

  it.each([['Boss Rush', BOSS_RUSH], ['Grand Tour', GRAND_TOUR]])('a %s stage starts with no chain and no hold from the last', (_name, mode) => {
    store().startRun('level1', { mode })
    kills(5)
    COMBO_HOLD.won = true
    store().setBoss({ name: 'Boss', hp: [1], maxHp: [1], harm: 1, defeated: false })
    store().setBoss({ name: 'Boss', hp: [0], maxHp: [1], harm: 1, defeated: true })
    store().endRun(40)
    resetComboRuntime()
    expect(store().runMode).toMatchObject({ mode: mode.mode, stage: 1 })
    expect(store().combo.count).toBe(0)
    expect(COMBO_HOLD.won).toBe(false)
    kills(5)
    tick(2)
    expect(store().combo.count).toBe(0)
  })
})

describe('frenzy', () => {
  it('starts on entering 5×, slows time, then hands back exactly 1', () => {
    kills(14)
    expect(frenzy).not.toHaveBeenCalled()
    kills(1, 0)
    expect(frenzy).toHaveBeenCalledOnce()
    expect(store().frenzy).toBe('on')
    tick(FRENZY.durationS / 2)
    expect(store().timeScale).toBeCloseTo(FRENZY.timeScale)
    tick(FRENZY.durationS)
    expect(store().timeScale).toBe(1)
    expect(store().frenzy).toBe('off')
  })

  it('waits out the cooldown before the next one', () => {
    kills(15)
    tick(5)
    kills(15)
    expect(frenzy).toHaveBeenCalledOnce()
    tick(3)
    tick(FRENZY.cooldownS)
    kills(15)
    expect(frenzy).toHaveBeenCalledTimes(2)
  })

  it('resetComboRuntime clears the clock and the cooldown', () => {
    kills(15)
    resetComboRuntime()
    expect(gameTime()).toBe(0)
    expect(comboTime()).toBe(0)
    store().resetCombo()
    kills(15)
    expect(frenzy).toHaveBeenCalledTimes(2)
  })
})
