import { describe, expect, it } from 'vitest'
import {
  applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints, forfeitWeakPoint, hitScore, hpFraction,
  BOSS_CALL, calledArrival, isDefeated, isExposed, maxHp, RIDE_ARRIVAL_GRACE_S, setRetracted, stageDue, weakPointHp, wornHarm, type BossSpec, type BossState,
} from './bossModel'
import { BLIMP_LAYOUT, BOSS_SPECS, GOLDEN_BLIMP, HELICOPTER, MAGMA_TITAN, blimpHullRadius } from './bossSpecs'
import { PLOUGH_HARM } from './scorpionSinkhole'
import { titanShut } from './titanMotion.hot'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'

const spec: BossSpec = {
  name: 'Test',
  tell: { seconds: 1, label: 'Test!' },
  reward: 100,
  weakPoints: [
    { id: 'a', radius: 10, offset: [0, 0, 0], hp: 2, score: 10, phase: 0 },
    { id: 'b', radius: 10, offset: [0, 0, 0], hp: 1, score: 10, phase: 0 },
    { id: 'core', radius: 10, offset: [0, 0, 0], hp: 3, score: 0, phase: 1 },
  ],
}

const ids = (s: BossState) => exposedWeakPoints(s).map((w) => w.id)
const hitAll = (s: BossState, id: string, n: number) => {
  for (let i = 0; i < n; i++) s = applyHit(s, id)
  return s
}

describe('bossModel', () => {
  it('starts with phase 0 exposed and full hp', () => {
    const s = createBossState(spec)
    expect(ids(s)).toEqual(['a', 'b'])
    expect(currentPhase(s)).toBe(0)
    expect(hpFraction(s)).toBe(1)
    expect(maxHp(spec)).toBe(6)
    expect(isDefeated(s)).toBe(false)
  })

  it('a later phase ignores hits until the earlier one is destroyed', () => {
    const s = createBossState(spec)
    expect(isExposed(s, 'core')).toBe(false)
    expect(applyHit(s, 'core')).toBe(s)
    expect(applyHit(s, 'nope')).toBe(s)
  })

  it('takes hits in order: a weak point loses hp, is destroyed at 0, then ignores hits', () => {
    let s = createBossState(spec)
    s = applyHit(s, 'a')
    expect(weakPointHp(s, 'a')).toBe(1)
    expect(ids(s)).toEqual(['a', 'b'])
    s = applyHit(s, 'a')
    expect(weakPointHp(s, 'a')).toBe(0)
    expect(ids(s)).toEqual(['b'])
    expect(applyHit(s, 'a')).toBe(s)
  })

  it('moves to the next phase once every weak point of the current one is destroyed', () => {
    let s = hitAll(createBossState(spec), 'a', 2)
    s = applyHit(s, 'b')
    expect(currentPhase(s)).toBe(1)
    expect(ids(s)).toEqual(['core'])
    expect(hpFraction(s)).toBeCloseTo(3 / 6)
  })

  it('is defeated when the last weak point falls, and stays put after', () => {
    let s = hitAll(createBossState(spec), 'a', 2)
    s = applyHit(s, 'b')
    s = hitAll(s, 'core', 2)
    expect(isDefeated(s)).toBe(false)
    expect(hpFraction(s)).toBeCloseTo(1 / 6)
    s = applyHit(s, 'core')
    expect(isDefeated(s)).toBe(true)
    expect(currentPhase(s)).toBe(-1)
    expect(ids(s)).toEqual([])
    expect(hpFraction(s)).toBe(0)
    expect(applyHit(s, 'core')).toBe(s)
  })

  it('pays every hit, the rest of a part on its break and the rest of the reward on the kill (#2252)', () => {
    let s = createBossState(spec)
    const paid = ['a', 'a', 'b', 'core', 'core', 'core'].map((id) => {
      const next = applyHit(s, id)
      const points = hitScore(s, next, id)
      s = next
      return points
    })
    expect(paid).toEqual([2, 8, 10, 8, 8, 84])
    expect(hitScore(s, applyHit(s, 'core'), 'core')).toBe(0)
    expect(bossMaxScore(spec)).toBe(120)
  })

  it('a forfeited weak point goes down unscored and opens the next phase, but never defeats the boss (#1747)', () => {
    let s = createBossState(spec)
    s = forfeitWeakPoint(s, 'a')
    expect(weakPointHp(s, 'a')).toBe(0)
    expect(forfeitWeakPoint(s, 'a')).toBe(s)
    expect(forfeitWeakPoint(s, 'nope')).toBe(s)
    s = forfeitWeakPoint(s, 'b')
    expect(ids(s)).toEqual(['core'])
    expect(forfeitWeakPoint(s, 'core')).toBe(s)
    expect(isDefeated(s)).toBe(false)
  })
})

describe('calledArrival', () => {
  it('brings a called boss in a tell after the call, at most BOSS_CALL.earliestS early, never late', () => {
    expect(calledArrival(40, 2, null)).toBe(40)
    expect(calledArrival(40, 2, 35)).toBe(40 - BOSS_CALL.earliestS)
    expect(calledArrival(40, 2, 37.5)).toBe(39.5)
    expect(calledArrival(40, 2, 39)).toBe(40)
  })
})

describe('stageDue', () => {
  it('comes at its seconds without a ride point', () => {
    expect(stageDue(39.9, 40, 0.9)).toBe(false)
    expect(stageDue(40, 40, 0)).toBe(true)
  })

  it('comes where the ride reaches, early or late, and waits at most the grace (#1145)', () => {
    expect(stageDue(39, 40, 0.494, 0.494)).toBe(true)
    expect(stageDue(41, 40, 0.48, 0.494)).toBe(false)
    expect(stageDue(40 + RIDE_ARRIVAL_GRACE_S, 40, 0.48, 0.494)).toBe(true)
  })
})

describe('bossSpecs', () => {
  it.each(Object.entries(BOSS_SPECS))('%s: unique weak points with positive hp and radius, phase 0 first', (_type, boss) => {
    const wps = boss.weakPoints
    expect(new Set(wps.map((w) => w.id)).size).toBe(wps.length)
    for (const w of wps) {
      expect(w.hp).toBeGreaterThan(0)
      expect(w.radius).toBeGreaterThan(0)
      expect(w.score).toBeGreaterThanOrEqual(0)
    }
    expect(Math.min(...wps.map((w) => w.phase))).toBe(0)
    expect(boss.reward).toBeGreaterThan(0)
    expect(boss.tell.seconds).toBeGreaterThan(0)
  })

  it.each(Object.entries(BOSS_SPECS))('%s: every hit pays, a full fight adds up to bossMaxScore, and the kill pays the most (#2252)', (_type, boss) => {
    let s = createBossState(boss)
    const paid: number[] = []
    while (!isDefeated(s)) {
      const { id } = exposedWeakPoints(s)[0]
      const next = applyHit(s, id)
      paid.push(hitScore(s, next, id))
      s = next
    }
    const kill = paid.pop()!
    for (const points of paid) expect(points).toBeGreaterThan(0)
    expect(paid.every(Number.isInteger)).toBe(true)
    expect(kill).toBeGreaterThan(Math.max(...paid))
    expect(paid.reduce((sum, points) => sum + points, kill)).toBe(bossMaxScore(boss))
  })

  it.each([1, 1.3, 2])('hits softened in the furrow, then of %d, pay the same in all as whole ones (#2910, #3233)', (harm) => {
    const { reward, weakPoints } = BOSS_SPECS.giantScorpion
    const stinger = weakPoints.find((w) => w.id === 'stinger')!
    let s = createBossState({ ...BOSS_SPECS.giantScorpion, weakPoints: [{ ...stinger, phase: 0 }] })
    let paid = 0
    for (let i = 0; !isDefeated(s); i++) {
      const next = applyHit(s, 'stinger', i < 14 ? PLOUGH_HARM : harm)
      paid += hitScore(s, next, 'stinger')
      s = next
    }
    expect(paid).toBe(reward)
  })

  it('a retracted weak point is not exposed, keeps its phase and takes no hits until shown again', () => {
    const cleared = hitAll(hitAll(createBossState(spec), 'a', 2), 'b', 1)
    const hidden = setRetracted(cleared, 'core', true)
    expect(ids(hidden)).toEqual([])
    expect(currentPhase(hidden)).toBe(1)
    expect(applyHit(hidden, 'core')).toBe(hidden)
    expect(setRetracted(hidden, 'core', true)).toBe(hidden)
    const shown = setRetracted(hidden, 'core', false)
    expect(ids(shown)).toEqual(['core'])
    expect(weakPointHp(applyHit(shown, 'core'), 'core')).toBe(2)
    expect(applyHit(setRetracted(createBossState(spec), 'core', true), 'a').retracted.has('core')).toBe(true)
  })

  it('the Golden Blimp: 5 golden balloons of 3 hits, then gas cells of 8 and 5 hits and a 3-hit gondola (#1059, #1426, #2359)', () => {
    const s = createBossState(GOLDEN_BLIMP)
    expect(ids(s)).toEqual(['balloon-0', 'balloon-1', 'balloon-2', 'balloon-3', 'balloon-4'])
    expect(exposedWeakPoints(s).map((w) => w.hp)).toEqual([3, 3, 3, 3, 3])
    let t = s
    for (const w of exposedWeakPoints(s)) t = hitAll(t, w.id, w.hp)
    expect(ids(t)).toEqual(['cell-0', 'cell-1', 'gondola'])
    expect(exposedWeakPoints(t).map((w) => w.hp)).toEqual([8, 5, 3])
    for (const w of exposedWeakPoints(t)) t = hitAll(t, w.id, w.hp)
    expect(isDefeated(t)).toBe(true)
  })
})

describe('blimpHullRadius', () => {
  const { hullX, hullRx, hullR, gondolaY } = BLIMP_LAYOUT

  it('closes at both ends, is never wider than hullR and clears the gondola', () => {
    expect(blimpHullRadius(hullX - hullRx)).toBe(0)
    expect(blimpHullRadius(hullX + hullRx)).toBe(0)
    expect(blimpHullRadius(hullX)).toBe(hullR)
    let widest = 0
    for (let x = hullX - hullRx; x <= hullX + hullRx; x += 1) widest = Math.max(widest, blimpHullRadius(x))
    expect(widest).toBeLessThanOrEqual(hullR)
    // The gondola's roof trim (19 + 2.5 above its centre) stays under the envelope.
    expect(gondolaY + 21.5).toBeLessThan(-hullR)
  })

  it('tapers the tail more than the nose', () => {
    expect(blimpHullRadius(hullX - hullRx * 0.8)).toBeLessThan(blimpHullRadius(hullX + hullRx * 0.8))
  })
})

describe('a boss whose parts wear out (#3358)', () => {
  /** A fight as the ride reviews' player shoots it: the first open part of `order`, and never one that is `shut` at that age. */
  interface Fight {
    boss: BossSpec
    level: string
    order: string[]
    shut?: (id: string, age: number, standing: (part: string) => boolean) => boolean
  }
  // The open hatch first, then the tail cell, the nose cell last.
  const BLIMP: Fight = {
    boss: GOLDEN_BLIMP,
    level: 'level1',
    order: ['balloon-0', 'balloon-1', 'balloon-2', 'balloon-3', 'balloon-4', 'gondola', 'cell-0', 'cell-1'],
  }
  const TITAN: Fight = {
    boss: MAGMA_TITAN,
    level: 'level5',
    order: ['heart', 'vent-l', 'vent-r', 'crown'],
    shut: (id, age, standing) => titanShut(id, age, standing('heart'), standing('vent-l') || standing('vent-r')),
  }
  const HELI: Fight = { boss: HELICOPTER, level: 'level7', order: ['searchlight', 'tail-rotor', 'hub'] }

  const unworn = (f: Fight): Fight => ({ ...f, boss: { ...f.boss, weakPoints: f.boss.weakPoints.map((w) => ({ ...w, worn: undefined })) } })

  /** Level second it falls to `rate` hits a second, all on it, from its arrival (null: it gets away), and what the fight paid. */
  const fight = ({ boss, level, order, shut }: Fight, rate: number) => {
    const at = shippedLevel(level).boss!.at
    let s = createBossState(boss)
    let paid = 0
    for (let n = 1; at + n / rate < RUN_SECONDS; n++) {
      const t = at + n / rate
      const id = order.find((part) => isExposed(s, part) && !shut?.(part, n / rate, (p) => weakPointHp(s, p) > 0))
      if (!id) continue
      const worn = wornHarm(boss.weakPoints.find((w) => w.id === id)!.worn, Math.ceil(RUN_SECONDS - t))
      const next = applyHit(s, id, worn)
      paid += hitScore(s, next, id, worn)
      s = next
      if (isDefeated(s)) return { fellAt: t, paid }
    }
    return { fellAt: null, paid }
  }

  it('takes one hit point a hit until its seconds come, and always without the rule', () => {
    expect(wornHarm({ lastS: 5, harm: 8 }, 6)).toBe(1)
    expect(wornHarm({ lastS: 5, harm: 8 }, 5)).toBe(8)
    expect(wornHarm(undefined, 0)).toBe(1)
  })

  it.each([BLIMP, TITAN, HELI])('$boss.name falls to a hit a second from 56 s, two seconds or more before the end, and pays a little less than in full', (f) => {
    const { fellAt, paid } = fight(f, 1)
    expect(fellAt).toBeGreaterThanOrEqual(56)
    expect(fellAt).toBeLessThanOrEqual(RUN_SECONDS - 2)
    expect(paid).toBeLessThan(bossMaxScore(f.boss))
    expect(paid).toBeGreaterThan(0.8 * bossMaxScore(f.boss))
    expect(fight(unworn(f), 1).fellAt).toBeNull()
  })

  it.each([BLIMP, TITAN, HELI])('leaves the fight of $boss.name with three hits a second as it was', (f) => {
    expect(fight(f, 3)).toEqual(fight(unworn(f), 3))
  })
})
