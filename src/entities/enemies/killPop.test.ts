import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { BONUS_SCORED_EVENT, ENEMY_HIT_FLASH_MS, KILL_POP_SCALE, type BonusScoredEvent, type EnemyKilledEvent } from '@/combat/hitFeedback'
import { setExplosionPool } from '@/effects/explosionPoolHandle'
import { BOSS_PART_DEATH_STYLE, DEATH_STYLES } from '@/effects/deathStyles'
import { CROW_DEATH_STYLE } from '@/effects/worldDeathStyles/desert'
import { emitBonus } from '@/combat/bonusScore'
import { createKillPop, finishKillPop, startKillPop, tickKillPop } from './killPop'

const initial = useGameStore.getState()
const killed = vi.fn()
const explode = vi.fn()

beforeEach(() => {
  useGameStore.setState(initial, true)
  eventBus.on('enemy:killed', killed)
  setExplosionPool({ explode, puff: vi.fn(), showstopper: vi.fn() })
})
afterEach(() => {
  eventBus.off('enemy:killed', killed)
  setExplosionPool(null)
  killed.mockReset()
  explode.mockReset()
})

describe('kill pop', () => {
  it('scores on the hit and pops the target', () => {
    const pop = createKillPop()
    const target = new THREE.Group()
    startKillPop(pop, target, 150)
    const s = useGameStore.getState()
    expect(s.kills).toBe(1)
    expect(s.score).toBe(150)
    expect(pop.active).toBe(true)
    expect(target.scale.x).toBe(KILL_POP_SCALE)
    expect(killed).not.toHaveBeenCalled()
  })

  it('swells an enemy drawn small from its own size, and gives it back', () => {
    const pop = createKillPop()
    pop.scale = 0.6
    const target = new THREE.Group()
    startKillPop(pop, target, 10)
    expect(target.scale.x).toBeCloseTo(0.6 * KILL_POP_SCALE)
    finishKillPop(pop, target, new THREE.Vector3(), CROW_DEATH_STYLE)
    expect(target.scale.x).toBe(0.6)
  })

  it('lasts ENEMY_HIT_FLASH_MS of game time and at least two ticks', () => {
    const pop = createKillPop()
    startKillPop(pop, null, 10)
    // One huge frame (the hit landed earlier in it): still drawn once more.
    expect(tickKillPop(pop, 1)).toBe(false)
    expect(tickKillPop(pop, 0)).toBe(true)

    startKillPop(pop, null, 10)
    const step = ENEMY_HIT_FLASH_MS / 1000 / 4
    const ticks = [1, 2, 3, 4].map(() => tickKillPop(pop, step))
    expect(ticks).toEqual([false, false, false, true])
    expect(tickKillPop(createKillPop(), 1)).toBe(false)
  })

  it("counts a trick shot on the hit and reports its call and points on the kill (#2459)", () => {
    useGameStore.setState({ tricks: 0 })
    const pop = createKillPop()
    Object.assign(pop, { label: 'Long Shot!', trick: 20 })
    startKillPop(pop, null, 35)
    expect(useGameStore.getState().tricks).toBe(1)
    finishKillPop(pop, null, new THREE.Vector3(), CROW_DEATH_STYLE)
    expect(killed).toHaveBeenLastCalledWith(expect.objectContaining({ label: 'Long Shot!', trick: 20 }))
  })

  it('ends in one enemy:killed with the points the hit paid, then the style burst', () => {
    const pop = createKillPop()
    const target = new THREE.Group()
    startKillPop(pop, target, 100)
    const paid = useGameStore.getState().score
    // The combo climbs a tier before the pop ends: the event still reports what the hit scored, so the
    // ride review's score by source adds up to the score (#2011: level 4's `other -70`).
    useGameStore.setState((s) => ({ combo: { ...s.combo, count: 15, multiplier: 5 } }))
    const at = new THREE.Vector3(1, 2, 3)
    finishKillPop(pop, target, at, CROW_DEATH_STYLE)
    const event = killed.mock.calls[0][0] as EnemyKilledEvent
    expect(event).toEqual({ position: at, combo: 15, multiplier: 1, score: paid, sound: 'flutter' })
    expect(explode).toHaveBeenCalledWith(at, CROW_DEATH_STYLE, true)
    expect(target.scale.x).toBe(1)
    expect(pop.active).toBe(false)
  })

  it('carries a boss part and the big popup only when asked', () => {
    const pop = createKillPop()
    startKillPop(pop, null, 400)
    finishKillPop(pop, null, new THREE.Vector3(), BOSS_PART_DEATH_STYLE, { bossPart: 'gondola', big: true })
    expect(killed.mock.calls[0][0]).toMatchObject({ bossPart: 'gondola', big: true })
    startKillPop(pop, null, 400)
    finishKillPop(pop, null, new THREE.Vector3(), DEATH_STYLES.balloon)
    expect(killed.mock.calls[1][0]).not.toHaveProperty('big')
  })
})

describe('a bonus that is no kill (#1415)', () => {
  it('scores at the multiplier without counting a kill, pops with its label and sound', () => {
    useGameStore.setState({ combo: { count: 12, multiplier: 2, lastKillTime: 0 } })
    const before = useGameStore.getState()
    const bonus = vi.fn()
    eventBus.on(BONUS_SCORED_EVENT, bonus)
    const at = new THREE.Vector3(1, 2, 3)
    emitBonus(at, { points: 25, label: 'Cut!' }, { sound: CROW_DEATH_STYLE.sound })
    eventBus.off(BONUS_SCORED_EVENT, bonus)
    const after = useGameStore.getState()
    const { multiplier, count } = before.combo
    expect(after.kills).toBe(before.kills)
    expect(after.combo.count).toBe(count)
    expect(after.score - before.score).toBe(Math.round(25 * multiplier))
    expect(killed).not.toHaveBeenCalled()
    const event = bonus.mock.calls[0][0] as BonusScoredEvent
    expect(event).toEqual({ position: at, multiplier, score: Math.round(25 * multiplier), label: 'Cut!', sound: CROW_DEATH_STYLE.sound })
  })
})
