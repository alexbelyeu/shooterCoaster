import { describe, expect, it } from 'vitest'
import { flickerGate, flickerProblems, flickerSpikes, flickerSummary, regionMeans, sceneFlicker, FLICKER_PROBE } from './flicker.mjs'

const frame = (t: number, value: (x: number, y: number) => number) => {
  const width = 16
  const height = 12
  const luma = new Float32Array(width * height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) luma[y * width + x] = value(x, y)
  return { t, width, height, luma }
}

describe('flicker', () => {
  it('averages each region', () => {
    const m = regionMeans(frame(0, (x) => (x < 8 ? 0 : 100)))
    expect(m[0]).toBe(0)
    expect(m[7]).toBe(100)
  })

  it('finds a region that lights up for one step and goes back', () => {
    const base = 60
    const probes = [0, 1, 2, 3, 4, 5].map((i) => frame(i / 10, (x, y) => (i === 2 && y < 2 && x < 2 ? base + 80 : base)))
    const spikes = flickerSpikes(probes)
    expect(spikes).toHaveLength(1)
    expect(spikes[0]).toMatchObject({ region: 'top 1/8', count: 1, first: 0.2 })
  })

  it('a steady fade or a lasting change is no flicker', () => {
    const fade = [0, 1, 2, 3, 4, 5].map((i) => frame(i / 10, () => 40 + i * 25))
    const change = [0, 1, 2, 3].map((i) => frame(i / 10, () => (i >= 2 ? 160 : 40)))
    expect(flickerSpikes(fade)).toEqual([])
    expect(flickerSpikes(change)).toEqual([])
  })
})

describe('a spike on the line (#3298)', () => {
  // A clear spike, then one `jump` up and `back` short of where it began.
  const run = (jump: number, back: number) =>
    [50, 100, 50, 50, 50 + jump, 50 + back].map((v, i) => frame(i / 2, (x, y) => (y < 2 && x < 2 ? v : 50)))

  it('is not counted, and `most` says another browser could', () => {
    expect(flickerSpikes(run(40, 6.1))[0]).toMatchObject({ count: 1, most: 2 })
    expect(flickerSpikes(run(17.8, 0))[0]).toMatchObject({ count: 1, most: 2 })
    expect(flickerSpikes(run(40, 7))[0]).toMatchObject({ count: 1, most: 1 })
  })

  it('is named in the line only when it could break the ceiling', () => {
    const spikes = flickerSpikes(run(40, 6.1))
    expect(flickerSummary('level5', spikes, { flickerSpikesMax: 1 })).toBe('level5 flicker: worst 1 / ceiling 1 (top 1/8, first at 0.5 s); another Chrome could read 2 (top 1/8)')
    expect(flickerSummary('level5', spikes, { flickerSpikesMax: 2 })).toBe('level5 flicker: worst 1 / ceiling 2 (top 1/8, first at 0.5 s)')
    expect(flickerSummary('level5', spikes, undefined)).toBe('level5 flicker: worst 1, no ceiling (top 1/8, first at 0.5 s)')
  })
})

describe('flicker ceiling (#2035)', () => {
  // A region that blinks for one step every third, from 1 s: four spikes, at 1, 2.5, 4 and 5.5 s.
  const blinking = Array.from({ length: 14 }, (_, i) => frame(i / 2, (x, y) => (i % 3 === 2 && y >= 10 && x >= 14 ? 200 : 50)))

  it('fails a region over its level ceiling, naming the level, the region and its first three spike times', () => {
    const spikes = flickerSpikes(blinking)
    expect(spikes[0]).toMatchObject({ region: 'bottom 8/8', count: 4 })
    const problems = flickerProblems('level3', spikes, { flickerSpikesMax: 3 })
    expect(problems).toEqual(['level3 flicker: bottom 8/8 4 spikes over budget 3 (at 1 s, 2.5 s, 4 s)'])
    expect(flickerGate({ flickerSpikesMax: 3 }, problems)).toEqual({ fail: problems, warn: [] })
    expect(flickerSummary('level3', spikes, { flickerSpikesMax: 3 })).toBe('level3 flicker: worst 4 / ceiling 3 — over (bottom 8/8, first at 1.0 s)')
  })

  it('passes a region at its ceiling, and a level without one', () => {
    const spikes = flickerSpikes(blinking)
    expect(flickerProblems('level3', spikes, { flickerSpikesMax: 4 })).toEqual([])
    expect(flickerProblems('level3', spikes, {})).toEqual([])
    expect(flickerSummary('level3', spikes, { flickerSpikesMax: 4 })).toBe('level3 flicker: worst 4 / ceiling 4 (bottom 8/8, first at 1.0 s)')
    expect(flickerSummary('level3', [], { flickerSpikesMax: 4 })).toBe('level3 flicker: worst 0 / ceiling 4')
    expect(flickerSummary('level6', spikes, undefined)).toBe('level6 flicker: worst 4, no ceiling (bottom 8/8, first at 1.0 s)')
  })

  it('flickerKnownOver only warns, until its issue lands', () => {
    const problems = flickerProblems('level10', flickerSpikes(blinking), { flickerSpikesMax: 1 })
    expect(flickerGate({ flickerSpikesMax: 1, flickerKnownOver: '#2029' }, problems)).toEqual({ fail: [], warn: problems })
    expect(flickerSummary('level10', flickerSpikes(blinking), { flickerSpikesMax: 1, flickerKnownOver: '#2029' })).toMatch(/worst 4 \/ ceiling 1 — over \(known, #2029\)/)
  })
})

describe('one measure: the pacing step and the review count the same scene probes (#2079)', () => {
  const probe = (t: number, corner: number) => {
    const { width, height } = FLICKER_PROBE
    const bytes = Buffer.alloc(width * height, 50)
    for (let y = height - 9; y < height; y++) for (let x = width - 12; x < width; x++) bytes[y * width + x] = corner
    return { t, luma: bytes.toString('base64') }
  }
  const blink = (t: number) => ([0.7, 1.5, 2.2, 3].some((b) => Math.abs(t - b) < 1e-6) ? 200 : 50)
  const levelTime = (i: number, step: number) => Number((i * step).toFixed(2))
  const pacing = Array.from({ length: 9 }, (_, i) => probe(levelTime(i, 0.5), blink(levelTime(i, 0.5))))
  const review = [{ t: 0, luma: '' }, ...Array.from({ length: 41 }, (_, i) => {
    let t = 0
    for (let k = 0; k < i; k++) t += 0.1
    return probe(t, blink(Number(t.toFixed(6))))
  })]

  it('counts the review on the pacing step\'s frames, so both see the same spikes', () => {
    const gate = sceneFlicker(pacing)
    expect(gate).toEqual([expect.objectContaining({ region: 'bottom 8/8', count: 2, first: 1.5 })])
    expect(sceneFlicker(review).map(({ region, count }) => ({ region, count }))).toEqual(gate.map(({ region, count }) => ({ region, count })))
  })

  it('counted every 0.1 s step, the blinks between pacing steps show too', () => {
    expect(sceneFlicker(review, 0.1)[0]).toMatchObject({ region: 'bottom 8/8', count: 4 })
  })
})
