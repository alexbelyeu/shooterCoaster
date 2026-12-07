import { describe, expect, it } from 'vitest'
import { SCORE_VALUES } from '@/levels/scoring'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { scoreLimits } from '@/levels/scoreLimits'
import { COMBO_TIERS, TOP_TIER } from '@/combat/comboTiers'
import {
  GOLEM_FEED, absorbFeedHit, createFeedingGolem, feedStep, golemDied, golemGlow, golemScale, golemWorth, hungryGolem, postGolem, swallow,
  type FeedingGolem,
} from './golemFeed.hot'

const golemAt = (x: number, z: number, time = 0, feeds = 0): FeedingGolem => {
  const g = createFeedingGolem()
  postGolem(g, x, z, time)
  g.feeds = feeds
  return g
}

describe('imps feed the golem (#1611)', () => {
  it('an imp picks the nearest hungry golem within reach', () => {
    const far = golemAt(GOLEM_FEED.reach + 1, 0)
    const near = golemAt(300, 0)
    const nearer = golemAt(0, 200)
    expect(hungryGolem(0, 0, 0, [far, near, nearer])).toBe(nearer)
    expect(hungryGolem(0, 0, 0, [far])).toBeNull()
  })

  it('a full golem, or one that stopped walking (shot, sinking), draws no imps', () => {
    expect(hungryGolem(0, 0, 0, [golemAt(100, 0, 0, GOLEM_FEED.maxFeeds)])).toBeNull()
    expect(hungryGolem(0, 0, 5, [golemAt(100, 0, 5 - GOLEM_FEED.postedWithin - 0.01)])).toBeNull()
    expect(hungryGolem(0, 0, 0, [createFeedingGolem()])).toBeNull()
  })

  it('hops along the ground to the golem and stops at its edge', () => {
    const g = golemAt(500, 0)
    const pos = { x: 0, z: 0 }
    let frames = 0
    while (!feedStep(pos, g, 1 / 60)) frames++
    expect(pos.x).toBeCloseTo(500 - GOLEM_FEED.swallow)
    expect(pos.z).toBe(0)
    // It covers the gap at its hop's speed: about two seconds.
    expect(frames / 60).toBeCloseTo((500 - GOLEM_FEED.swallow) / GOLEM_FEED.speed, 1)
  })

  it('swallows at most maxFeeds imps, telling the golem each time', () => {
    const g = golemAt(0, 0)
    const told: number[] = []
    g.onFeed = (n) => told.push(n)
    for (let i = 0; i < GOLEM_FEED.maxFeeds + 2; i++) swallow(g, 0)
    expect(g.feeds).toBe(GOLEM_FEED.maxFeeds)
    expect(told).toEqual([1, 2, 3])
  })

  it('each feed makes it bigger, hotter, one hit tougher and worth the imp more', () => {
    expect(golemScale(0)).toBe(1)
    expect(golemScale(1)).toBeCloseTo(1.15)
    expect(golemGlow(2, 1)).toBeGreaterThan(golemGlow(2, 0))
    expect(golemWorth(SCORE_VALUES.lavaGolem, 2)).toBe(SCORE_VALUES.lavaGolem + 2 * SCORE_VALUES.fireImp)
    const g = golemAt(0, 0, 0, 2)
    expect([absorbFeedHit(g), absorbFeedHit(g), absorbFeedHit(g)]).toEqual([true, true, false])
  })

  it('feeding moves points, never makes them, and a full golem is inside the server\'s limits', () => {
    const level5 = getLevelConfig('level5')!
    // A fed golem pays exactly what the imps it swallowed would have.
    expect(GOLEM_FEED.worth).toBe(SCORE_VALUES.fireImp)
    // The leaderboard's one-kill bound covers a full golem (without the boss, whose last weak point is bigger still).
    expect(scoreLimits({ ...level5, boss: undefined }).maxKillPoints).toBeGreaterThanOrEqual(golemWorth(SCORE_VALUES.lavaGolem, GOLEM_FEED.maxFeeds) * COMBO_TIERS[TOP_TIER].multiplier)
  })

  it('stops being hungry the moment its kill goes through, so a late imp is not swallowed and lost', () => {
    const g = golemAt(0, 0, 10, 1)
    expect(swallow(g, 10.1)).toBe(true)
    golemDied(g)
    expect(hungryGolem(0, 0, 10.2, [g])).toBeNull()
    expect(swallow(g, 10.2)).toBe(false)
    expect(g.feeds).toBe(2)
  })
})
