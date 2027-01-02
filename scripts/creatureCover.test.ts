import { describe, expect, it } from 'vitest'
import { coverCell, coverLines, coverMetrics } from './creatureCover.mjs'

type Covers = { id: string; type: string; share: number }[]

const ride = (end: number, cover: (t: number) => Covers, giants: (t: number) => Covers = () => []) =>
  Array.from({ length: Math.round(end * 10) }, (_, i) => ({ t: i / 10, cover: cover(i / 10), giants: i % 5 ? null : giants(i / 10) }))
const toucan = (share: number, id = 'a') => ({ id, type: 'toucan', share })

describe('coverMetrics (#3403)', () => {
  it('names the largest enemy and when, and every stretch over a fifth', () => {
    const { enemies } = coverMetrics(ride(10, (t) => (t >= 3 && t < 3.4 ? [toucan(t === 3.2 ? 0.52 : 0.3)] : t >= 6 && t < 6.2 ? [toucan(0.25)] : [toucan(0.2)])), 10)
    expect(enemies).toEqual({
      largest: { type: 'toucan', share: 0.52, t: 3.2 },
      over: [{ type: 'toucan', start: 3, end: 3.4, share: 0.52 }, { type: 'toucan', start: 6, end: 6.2, share: 0.25 }],
    })
  })

  it('keeps two creatures over the lens at once apart, and closes a stretch at the end of the run', () => {
    const { enemies } = coverMetrics(ride(2, (t) => [...(t >= 1 ? [toucan(0.3)] : []), ...(t >= 1.5 ? [toucan(0.4, 'b')] : [])]), 2)
    expect(enemies.over).toEqual([{ type: 'toucan', start: 1, end: 2, share: 0.3 }, { type: 'toucan', start: 1.5, end: 2, share: 0.4 }])
  })

  it('reads the boss and the champion apart, each reading holding until the next', () => {
    const { enemies, giants } = coverMetrics(ride(5, () => [], (t) => (t >= 2 && t < 3 ? [{ id: 'boss', type: 'boss', share: 0.6 }] : [])), 5)
    expect(enemies).toEqual({ largest: null, over: [] })
    expect(giants.over).toEqual([{ type: 'boss', start: 2, end: 3, share: 0.6 }])
  })
})

it('prints a line for the enemies and one for the giants, and a cell for the table', () => {
  const covered = coverMetrics(ride(5, (t) => (t === 3 ? [toucan(0.5)] : []), () => [{ id: 'champion', type: 'champion', share: 0.12 }]), 5)
  expect(coverLines(covered)).toEqual([
    'one enemy covers the picture most: toucan 50% at 3.0 s; over 20%: toucan 3.0-3.1 s (50%)',
    'boss and champion, meant to be big: champion 12% at 0.0 s; over 20%: never',
  ])
  expect(coverCell(covered)).toBe('50% toucan')
  const clear = coverMetrics(ride(5, () => []), 5)
  expect(coverLines(clear)[0]).toBe('one enemy covers the picture most: none over 10%')
  expect(coverCell(clear)).toBe('under 10%')
})
