import { describe, expect, it } from 'vitest'
import { CRAWL, crawlClock, crawlRoute, newCrawlPose } from './templeSpiderMotion'
import { crawlPose } from './templeSpiderMotion.hot'

const wall = { width: 300, height: 200 }

describe('temple spider crawl (#1195)', () => {
  const route = crawlRoute({ u: 150, v: 100 }, wall, 7)

  it('keeps every spot inside its wall by the margin and loops back to its first', () => {
    for (let k = 0; k < route.u.length; k++) {
      expect(route.u[k]).toBeGreaterThanOrEqual(CRAWL.margin)
      expect(route.u[k]).toBeLessThanOrEqual(wall.width - CRAWL.margin)
      expect(route.v[k]).toBeGreaterThanOrEqual(CRAWL.margin)
      expect(route.v[k]).toBeLessThanOrEqual(wall.height - CRAWL.margin)
    }
    const pose = newCrawlPose()
    crawlPose(route, CRAWL.drop + route.loop - 1e-6, pose)
    expect(Math.hypot(pose.u - route.u[0], pose.v - route.v[0])).toBeLessThan(0.5)
  })

  it('drops onto its first spot from above, then pauses there, stood off the face', () => {
    const pose = newCrawlPose()
    crawlPose(route, 0, pose)
    expect(pose.phase).toBe('drop')
    expect(pose.v).toBeCloseTo(route.v[0] + route.drop)
    expect(route.drop).toBe(Math.min(CRAWL.dropHeight, wall.height - route.v[0]))
    crawlPose(route, CRAWL.drop + 0.01, pose)
    expect([pose.phase, pose.u, pose.v, pose.off]).toEqual(['pause', route.u[0], route.v[0], CRAWL.standoff])
  })

  it('moves continuously, never closer to the face than its standoff', () => {
    const pose = newCrawlPose()
    let prev = { u: route.u[0], v: route.v[0] + route.drop }
    let maxStep = 0
    let minOff = Infinity
    for (let t = 0; t < CRAWL.drop + 2 * route.loop; t += 1 / 60) {
      crawlPose(route, t, pose)
      maxStep = Math.max(maxStep, Math.hypot(pose.u - prev.u, pose.v - prev.v))
      minOff = Math.min(minOff, pose.off)
      prev = { u: pose.u, v: pose.v }
    }
    expect(maxStep).toBeLessThan(6)
    expect(minOff).toBe(CRAWL.standoff)
  })

  it('a startled one runs its clock faster', () => {
    expect(crawlClock(1, 0.1, true)).toBeCloseTo(1 + 0.1 * CRAWL.startleRate)
    expect(crawlClock(1, 0.1, false)).toBeCloseTo(1.1)
  })

  it('never starts its drop above its wall: a passage wall has stone over it (#1247)', () => {
    for (const w of [{ width: 300, height: 44 }, wall, { width: 300, height: 600 }]) {
      for (const v of [0, 20, 100, 400]) {
        const r = crawlRoute({ u: 150, v }, w, 3)
        const pose = newCrawlPose()
        let top = -Infinity
        for (let t = 0; t < CRAWL.drop + r.loop; t += 1 / 30) top = Math.max(top, crawlPose(r, t, pose).v)
        expect(top).toBeLessThanOrEqual(w.height)
      }
    }
  })
})
