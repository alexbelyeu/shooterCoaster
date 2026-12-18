import { describe, expect, it } from 'vitest'
import { CROSSWIND, bendAt, driftAt, gustAt, gustIndexAt, readsTheWind, tapLedTheWind, type Gust } from './crosswind'
import { getLevelConfig } from '@/levels/LevelRegistry'

const GUSTS: Gust[] = [
  { start: 5, end: 10, dir: 1, strength: 0.8 },
  { start: 18, end: 22, dir: -1, strength: 1 },
]

describe('crosswind gusts', () => {
  it('rise over the ramp, hold and fall, signed by direction', () => {
    expect(gustAt(GUSTS, 5)).toBe(0)
    expect(gustAt(GUSTS, 5.5)).toBeCloseTo(0.4, 5)
    expect(gustAt(GUSTS, 5 + CROSSWIND.rampSeconds)).toBeCloseTo(0.8, 5)
    expect(gustAt(GUSTS, 7.5)).toBeCloseTo(0.8, 5)
    expect(gustAt(GUSTS, 9.5)).toBeCloseTo(0.4, 5)
    expect(gustAt(GUSTS, 20)).toBeCloseTo(-1, 5)
    expect(gustIndexAt(GUSTS, 20)).toBe(1)
  })

  it('blow nowhere outside a gust or on a still level', () => {
    for (const t of [0, 4.9, 10, 14, 22, 40]) expect(gustAt(GUSTS, t)).toBe(0)
    expect(gustIndexAt(GUSTS, 14)).toBe(-1)
    expect(gustAt(undefined, 7)).toBe(0)
  })

  it('level 9 blows on the lift, over the islands and at the airtime hill; never in the whiteout or the boss fight', () => {
    const level = getLevelConfig('level9')!
    const gusts = level.crosswind!
    expect(gusts).toHaveLength(3)
    for (const t of [16, 16.5, 17]) expect(gustAt(gusts, t)).toBe(0)
    let inFight = 0
    for (let t = level.boss!.at; t < 60; t += 0.5) inFight += Math.abs(gustAt(gusts, t))
    expect(inFight).toBe(0)
    expect([7, 20, 27.5].map((t) => gustAt(gusts, t) !== 0)).toEqual([true, true, true])
    expect(getLevelConfig('level1')!.crosswind).toBeUndefined()
  })
})

describe('the bend of a shot', () => {
  it('grows with distance and stays under its cap', () => {
    const ds = [0, 10, 30, 60, 100, CROSSWIND.fullDistance, 300, 1000]
    const bends = ds.map((d) => bendAt(d, 1))
    for (let i = 1; i < bends.length; i++) expect(bends[i]).toBeGreaterThan(bends[i - 1])
    expect(Math.max(...ds.slice(1).map((d, i) => bends[i + 1] / d))).toBeLessThanOrEqual(CROSSWIND.capAngle + 1e-12)
    expect(bendAt(1000, 1) / 1000).toBeCloseTo(CROSSWIND.capAngle, 10)
    // A near target barely needs a lead: under a quarter of the cap's angle at 30 units.
    expect(bendAt(30, 1) / 30).toBeLessThan(CROSSWIND.capAngle / 4)
  })

  it('scales with the gust and is nothing without one', () => {
    expect(bendAt(80, 0)).toBe(0)
    expect(bendAt(80, -0.5)).toBeCloseTo(bendAt(80, 1) / 2, 10)
  })

  it('drifts downwind: right in a gust blowing right, left in one blowing left', () => {
    expect(driftAt(80, 0.5)).toBe(bendAt(80, 0.5))
    expect(driftAt(80, -0.5)).toBe(-bendAt(80, 0.5))
    expect(driftAt(80, 0)).toBe(0)
  })
})

describe('Read the Wind!', () => {
  it('pays when the straight line would have missed and the gust carried the shot on', () => {
    expect(readsTheWind(1, 3, 2.5)).toBe(true)
    expect(readsTheWind(-0.6, 2.5, 2.5)).toBe(true)
  })

  it('pays nothing for a shot aimed straight at the target or with no gust', () => {
    expect(readsTheWind(1, 0.4, 2.5)).toBe(false)
    expect(readsTheWind(0, 3, 2.5)).toBe(false)
    // Aimed at a near target's centre, the bend stays inside its radius.
    expect(readsTheWind(1, bendAt(20, 1), 2.5)).toBe(false)
    expect(readsTheWind(1, bendAt(120, 1), 2.5)).toBe(true)
  })
})

describe('an assisted read (#1473)', () => {
  it('pays only when the tap itself led, upwind of the target\'s edge', () => {
    expect(tapLedTheWind(30, 12)).toBe(true)
    expect(tapLedTheWind(12, 12)).toBe(true)
  })

  it('pays nothing for a tap on the target that aim assist carried to the lead', () => {
    expect(tapLedTheWind(0, 12)).toBe(false)
    expect(tapLedTheWind(8, 12)).toBe(false)
    expect(tapLedTheWind(-30, 12)).toBe(false)
  })
})
