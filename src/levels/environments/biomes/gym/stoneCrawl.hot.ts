/**
 * The stone gaze's crawl (#1627): when the Medusa's stone reaches the rails the car grinds to a crawl, and lurches on
 * when her stare breaks. The crawl is in the solved ride (`gymTrack.ts` pins it with two beats, `from` to `to`), so a
 * rider who never breaks the stare crawls the whole of it. Breaking it frees the car: the ride's clock (its plan's
 * seconds) runs `lurch` times as fast through what is left of the crawl, then slows until it is back on the level's
 * clock at `resume`, the next beat, so the run's end still finds the car where the storyboard put it.
 *
 * It rides the ride's drag slot (`track/rideDrag.hot.ts`) while the Medusa is up; `Medusa.tsx` calls `releaseCrawl`.
 */
export const STONE_CRAWL = {
  /** Plan seconds the crawl starts and ends: about when the model player's stare holds the rails (#1395's review). */
  from: 49.5,
  to: 54,
  /** The storyboard's next beat (the finale's end), by which the ride is back on the level's clock. */
  resume: 60,
  /** How many times as fast the freed car rides the rest of the crawl: about the finale's own pace. */
  lurch: 4,
} as const

let released = false
/** Plan seconds the ride is ahead of the level's clock. */
let ahead = 0

/** The stare broke (or she fell): the car leaves the crawl, or never enters it. */
export function releaseCrawl(): void {
  released = true
}

export function resetCrawl(): void {
  released = false
  ahead = 0
}

/** Plan seconds the ride is ahead of the level's clock. */
export function crawlAhead(): number {
  return ahead
}

/**
 * Plan seconds to ride over `dt` level seconds from plan second `time`, for crawl `c`: `dt` unless the car has been freed;
 * then `lurch` × as fast inside the crawl, and after it slower in proportion until both clocks reach `resume` together.
 */
export function crawlStep(time: number, dt: number, isReleased: boolean, aheadBy: number, c: typeof STONE_CRAWL): number {
  if (!isReleased || time < c.from || time >= c.resume) return dt
  if (time < c.to) {
    const fast = dt * c.lurch
    if (time + fast <= c.to) return fast
    // Out of the crawl partway through the step: the rest of it at the level's pace.
    return c.to - time + (dt - (c.to - time) / c.lurch)
  }
  const level = time - aheadBy
  if (aheadBy <= 0) return dt
  if (c.resume - level <= dt) return Math.max(c.resume - time, 0) + Math.max(dt - (c.resume - level), 0)
  return (dt * (c.resume - time)) / (c.resume - level)
}

/** The drag slot's `frames` (60 a second) from the ride's plan second `time`. */
function crawlFrames(frames: number, time: number): number {
  const dt = frames / 60
  const step = crawlStep(time, dt, released, ahead, STONE_CRAWL)
  ahead += step - dt
  return step * 60
}

/** What `Medusa.tsx` installs into `track/rideDrag.hot.ts` while she is up. */
export const stoneCrawl = { frames: crawlFrames, lost: () => -ahead }
