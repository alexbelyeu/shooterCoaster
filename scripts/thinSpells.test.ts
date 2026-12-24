import { describe, expect, it } from 'vitest'
import { spells, thinLines, thinMetrics, thinShareBeforeBoss } from './thinSpells.mjs'

/** A ride sampled every 0.1 s to `end`, `targets(t)` in reach at t. */
const ride = (end: number, targets: (t: number) => number, stage: (t: number) => string = () => 'waiting') =>
  Array.from({ length: Math.round(end * 10) }, (_, i) => ({ t: i / 10, targets: targets(i / 10), bossStage: stage(i / 10), bossTell: stage(i / 10) === 'incoming' }))

describe('spells (#2518)', () => {
  it('lists each spell long enough by its start and end, and no shorter one', () => {
    const samples = ride(20, (t) => ((t >= 3 && t < 3.4) || (t >= 8 && t < 8.3) || (t >= 12 && t < 14) ? 0 : 4))
    expect(spells(samples, 20, 0, 0.4)).toEqual([{ start: 3, end: 3.4 }, { start: 12, end: 14 }])
  })

  it('runs one spell through steps with one target and steps with none', () => {
    const samples = ride(10, (t) => (t < 4 ? 3 : t < 5 ? 1 : t < 5.5 ? 0 : t < 6 ? 1 : 2))
    expect(spells(samples, 10, 1, 1.5)).toEqual([{ start: 4, end: 6 }])
  })

  it('closes a spell still open at the end of the run', () => {
    expect(spells(ride(10, (t) => (t < 8 ? 3 : 0)), 10, 0, 0.4)).toEqual([{ start: 8, end: 10 }])
  })

  it("stops at the boss's defeat: what follows is the run's coda", () => {
    const samples = ride(20, (t) => (t < 14 ? 3 : 0), (t) => (t < 10 ? 'waiting' : t < 15 ? 'active' : 'defeated'))
    expect(spells(samples, 20, 0, 0.4)).toEqual([{ start: 14, end: 15 }])
  })
})

describe('thinShareBeforeBoss', () => {
  it("counts from 2 s in to the boss's tell", () => {
    const samples = ride(20, (t) => (t < 4 ? 1 : t < 10 ? 5 : 0), (t) => (t < 10 ? 'waiting' : t < 13 ? 'incoming' : 'active'))
    expect(thinShareBeforeBoss(samples)).toBe(0.25)
  })

  it('has none for a run that never got going', () => {
    expect(thinShareBeforeBoss(ride(1, () => 0))).toBeNull()
  })
})

it('prints the spells as start-end seconds', () => {
  expect(thinLines(thinMetrics(ride(10, (t) => (t >= 3 && t < 5 ? 0 : 4)), 10))).toEqual([
    'nothing shootable for 0.4 s or more: 3.0-5.0 s',
    'one target or none for 1.5 s or more: 3.0-5.0 s',
    'one target or none before the boss: 25% of the ride',
  ])
  expect(thinLines({ empty: [], thin: [], shareBeforeBoss: null })[0]).toBe('nothing shootable for 0.4 s or more: none')
})
