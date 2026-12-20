import zlib from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { flickerGate, flickerProblems, flickerSpikes, flickerSummary, pngLuma, regionMeans } from './flicker.mjs'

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

describe('flicker ceiling (#2035)', () => {
  // A region that blinks for one step every third, from 1 s: four spikes, at 1, 2.5, 4 and 5.5 s.
  const blinking = Array.from({ length: 14 }, (_, i) => frame(i / 2, (x, y) => (i % 3 === 2 && y >= 10 && x >= 14 ? 200 : 50)))

  it('fails a region over its level ceiling, naming the level, the region and its first three spike times', () => {
    const spikes = flickerSpikes(blinking)
    expect(spikes[0]).toMatchObject({ region: 'bottom 8/8', count: 4 })
    const problems = flickerProblems('level3', spikes, { flickerSpikesMax: 3 })
    expect(problems).toEqual(['level3 flicker: bottom 8/8 4 spikes over budget 3 (at 1 s, 2.5 s, 4 s)'])
    expect(flickerGate({ flickerSpikesMax: 3 }, problems)).toEqual({ fail: problems, warn: [] })
    expect(flickerSummary('level3', spikes, { flickerSpikesMax: 3 })).toBe('level3 flicker: worst bottom 8/8 4 spikes (first at 1.0 s), ceiling 3')
  })

  it('passes a region at its ceiling, and a level without one', () => {
    const spikes = flickerSpikes(blinking)
    expect(flickerProblems('level3', spikes, { flickerSpikesMax: 4 })).toEqual([])
    expect(flickerProblems('level3', spikes, {})).toEqual([])
    expect(flickerSummary('level3', [], { flickerSpikesMax: 4 })).toBe('level3 flicker: no spike, ceiling 4')
  })

  it('flickerKnownOver only warns, until its issue lands', () => {
    const problems = flickerProblems('level10', flickerSpikes(blinking), { flickerSpikesMax: 1 })
    expect(flickerGate({ flickerSpikesMax: 1, flickerKnownOver: '#2029' }, problems)).toEqual({ fail: [], warn: problems })
  })
})

/** A 3x2 RGB PNG, each row under its own filter (Sub, then Paeth), to exercise the unfiltering. */
function png(rows: number[][][], filters: number[]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    return Buffer.concat([len, Buffer.from(type, 'ascii'), data, Buffer.alloc(4)])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(rows[0].length, 0)
  ihdr.writeUInt32BE(rows.length, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const raw: number[] = []
  let prev: number[] = new Array(rows[0].length * 3).fill(0)
  rows.forEach((r, y) => {
    const line = r.flat()
    raw.push(filters[y])
    line.forEach((v, i) => {
      const a = i >= 3 ? line[i - 3] : 0
      const b = prev[i]
      const c = i >= 3 ? prev[i - 3] : 0
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      const pred = filters[y] === 1 ? a : filters[y] === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0
      raw.push((v - pred) & 255)
    })
    prev = line
  })
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))])
}

describe('pngLuma', () => {
  it('decodes filtered RGB rows to luma', () => {
    const white = [255, 255, 255]
    const black = [0, 0, 0]
    const red = [255, 0, 0]
    const { width, height, luma } = pngLuma(png([[white, black, red], [red, white, black]], [1, 4]))
    expect([width, height]).toEqual([3, 2])
    expect(Array.from(luma).map((v) => Math.round(v))).toEqual([255, 0, 54, 54, 255, 0])
  })

  it('refuses a PNG it cannot read', () => {
    const buf = png([[[0, 0, 0]]], [0])
    buf[24] = 16
    expect(() => pngLuma(buf)).toThrow(/unsupported/)
  })
})
