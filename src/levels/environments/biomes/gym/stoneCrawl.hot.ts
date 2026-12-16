/**
 * The stone gaze's crawl (#1627): the solved ride crawls from `from` to `to` (`gymTrack.ts` pins it with two beats); once
 * the Medusa's stare breaks, the ride's clock runs `lurch` times as fast through the rest of it, then slower until both
 * clocks meet at `resume`, the next beat. Installed in the ride's drag slot by `Medusa.tsx`.
 */
export const STONE_CRAWL = {
  /** Plan seconds: about when the model player's stare holds the rails (#1395's review). */
  from: 49.5,
  to: 54,
  resume: 60,
  /** About the serpentine's own pace against the crawl's. */
  lurch: 4,
} as const

let released = false
/** Plan seconds the ride is ahead of the level's clock. */
let ahead = 0

export function releaseCrawl(): void {
  released = true
}

export function resetCrawl(): void {
  released = false
  ahead = 0
}

/** Plan seconds to ride over `dt` level seconds from plan second `time`, `aheadBy` ahead of the level's clock. */
export function crawlStep(time: number, dt: number, isReleased: boolean, aheadBy: number, c: typeof STONE_CRAWL): number {
  if (!isReleased || time < c.from || time >= c.resume) return dt
  if (time < c.to) {
    const fast = dt * c.lurch
    if (time + fast <= c.to) return fast
    return c.to - time + (dt - (c.to - time) / c.lurch)
  }
  const level = time - aheadBy
  if (aheadBy <= 0) return dt
  if (c.resume - level <= dt) return Math.max(c.resume - time, 0) + Math.max(dt - (c.resume - level), 0)
  return (dt * (c.resume - time)) / (c.resume - level)
}

function crawlFrames(frames: number, time: number): number {
  const dt = frames / 60
  const step = crawlStep(time, dt, released, ahead, STONE_CRAWL)
  ahead += step - dt
  return step * 60
}

export const stoneCrawl = { frames: crawlFrames, lost: () => -ahead }
