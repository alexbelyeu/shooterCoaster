import { describe, expect, it } from 'vitest'
import { crawlAhead, crawlStep, releaseCrawl, resetCrawl, STONE_CRAWL, stoneCrawl } from './stoneCrawl.hot'

/** Rides level seconds `from` to `to` at 60 fps through the installed source; returns the plan second reached. */
function ride(from: number, to: number, releaseAt = Infinity): { time: number; out: number[] } {
  let time = from
  const out: number[] = []
  for (let level = from; level < to - 1e-9; level += 1 / 60) {
    if (level >= releaseAt) releaseCrawl()
    time += stoneCrawl.frames(1, time) / 60
    out.push(time)
  }
  return { time, out }
}

describe('the stone gaze crawl (#1627)', () => {
  it('leaves the plan alone until the stare breaks', () => {
    resetCrawl()
    expect(ride(40, 61).time).toBeCloseTo(61, 6)
    expect(crawlStep(50, 0.1, false, 0, STONE_CRAWL)).toBe(0.1)
  })

  it('lurches through the rest of the crawl when the stare breaks, then is back on the level clock at the finale\'s end', () => {
    resetCrawl()
    const { out } = ride(40, 61, 51)
    const at = (level: number) => out[Math.round((level - 40) * 60) - 1]
    // Freed at 51 s, 3 s of crawl left at 4× takes 0.75 s.
    expect(Math.abs(at(51.75) - STONE_CRAWL.to)).toBeLessThan(0.1)
    // Ahead after the crawl, never behind, and on time by the next beat.
    expect(at(56)).toBeGreaterThan(56)
    expect(at(STONE_CRAWL.resume)).toBeCloseTo(STONE_CRAWL.resume, 3)
    expect(at(61)).toBeCloseTo(61, 3)
    expect(crawlAhead()).toBeCloseTo(0, 3)
    // The plan's clock never runs backwards.
    for (let i = 1; i < out.length; i++) expect(out[i]).toBeGreaterThanOrEqual(out[i - 1])
  })

  it('skips the crawl when the stare broke before it, and does nothing once it is past', () => {
    resetCrawl()
    const early = ride(40, 61, 45).out
    const through = early[Math.round((STONE_CRAWL.from + (STONE_CRAWL.to - STONE_CRAWL.from) / STONE_CRAWL.lurch - 40) * 60) - 1]
    expect(Math.abs(through - STONE_CRAWL.to)).toBeLessThan(0.1)
    resetCrawl()
    expect(ride(40, 61, 55).time).toBeCloseTo(61, 6)
  })
})
