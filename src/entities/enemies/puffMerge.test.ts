import { describe, expect, it } from 'vitest'
import { getAllLevels } from '@/levels/LevelRegistry'
import { SCORE_VALUES } from '@/levels/scoring'
import { BOLT, PULL, THUNDERHEAD, thunderheadBonus, thunderheadCount, STORM, boltSide, createFlock, joinFlock, loseMember, roleOf, type Flock, type P3 } from './puffMerge'
import { boltPass, boltsBy, pulledTo, stepFlock, stormRise } from './puffMerge.hot'

/** A line of puffs 150 apart, all arrived at second 0, the threes chosen. */
function line(n: number): Flock {
  const flock = createFlock()
  for (let i = 0; i < n; i++) joinFlock(flock, `p${i}`, { x: i * 150, y: 300, z: -800 }, 0)
  stepFlock(flock, PULL.formS, 0)
  return flock
}

/** Steps the flock at 60 fps from its formation for `seconds` under a constant gust. */
function run(flock: Flock, seconds: number, gust = 0) {
  for (let t = PULL.formS; t <= PULL.formS + seconds; t += 1 / 60) stepFlock(flock, t, gust)
}

/** Seconds until the first three touches, under `gust`. */
function mergeTime(gust: number): number {
  const flock = line(3)
  run(flock, 10, gust)
  return flock.threes[0].mergedAt - PULL.formS
}

const dist = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

describe('puffMerge', () => {
  it('pairs nearest neighbours into threes, at most THUNDERHEAD.perWave a wave, the rest left free', () => {
    const flock = line(10)
    expect(flock.threes.map((t) => [...t.members].sort((a, b) => a - b))).toEqual([[0, 1, 2], [3, 4, 5]])
    expect(roleOf(flock, 9)).toBe('free')
    expect(thunderheadCount({ type: 'stormPuff', count: 10, merge: true })).toBe(THUNDERHEAD.perWave)
  })

  it('leaves puffs too far apart unpulled', () => {
    const flock = createFlock()
    for (let i = 0; i < 3; i++) joinFlock(flock, `p${i}`, { x: i * 2000, y: 0, z: 0 }, 0)
    stepFlock(flock, PULL.formS, 0)
    expect(flock.threes).toEqual([])
  })

  it('pulls a three towards its centre until they touch, then the host swells and the others are eaten', () => {
    const flock = line(3)
    const c = flock.threes[0].centre
    const before = dist(pulledTo(flock, 2, PULL.formS, { x: 0, y: 0, z: 0 }), c)
    run(flock, PULL.seconds / 2)
    const mid = dist(pulledTo(flock, 2, PULL.formS + PULL.seconds / 2, { x: 0, y: 0, z: 0 }), c)
    expect(mid).toBeLessThan(before)
    expect(roleOf(flock, 2)).toBe('pulling')
    run(flock, PULL.seconds + 0.1)
    const at = flock.threes[0].mergedAt
    expect(dist(pulledTo(flock, 2, at, { x: 0, y: 0, z: 0 }), c)).toBeCloseTo(PULL.touch, 0)
    expect(dist(pulledTo(flock, 2, at + STORM.swellS, { x: 0, y: 0, z: 0 }), c)).toBeCloseTo(0, 3)
    expect(roleOf(flock, 1)).toBe('host')
    expect(roleOf(flock, 0)).toBe('eaten')
  })

  it('needs all three: one shot before they touch and the rest never merge', () => {
    const flock = line(3)
    run(flock, 1)
    loseMember(flock, 0)
    run(flock, 10)
    expect(flock.threes[0].mergedAt).toBe(-1)
    expect([0, 1, 2].map((i) => roleOf(flock, i))).toEqual(['free', 'free', 'free'])
  })

  it('a gust herds them faster, whichever way it blows', () => {
    const calm = mergeTime(0)
    expect(calm).toBeCloseTo(PULL.seconds, 1)
    expect(mergeTime(1)).toBeLessThan(calm / 2)
    expect(mergeTime(-1)).toBeCloseTo(mergeTime(1), 5)
  })

  it('throws a bolt every period after the swell, alternating sides, and stops once it rises away', () => {
    expect(boltsBy(BOLT.first - 0.01)).toBe(0)
    expect(boltsBy(BOLT.first)).toBe(1)
    expect(boltsBy(BOLT.first + BOLT.period)).toBe(2)
    expect(boltsBy(STORM.lifeS + 5)).toBe(boltsBy(STORM.lifeS))
    expect([0, 1, 2].map(boltSide)).toEqual([1, -1, 1])
    expect(stormRise(STORM.lifeS)).toBe(0)
    expect(stormRise(STORM.lifeS + STORM.goS / 2)).toBeGreaterThan(0)
    expect(stormRise(STORM.lifeS + STORM.goS + 0.01)).toBe(-1)
  })

  it("a bolt passes the camera, never through it, from wherever the thunderhead hangs", () => {
    const cam = { x: 10, y: 50, z: 20 }
    const right = { x: 1, y: 0, z: 0 }
    const up = { x: 0, y: 1, z: 0 }
    for (const from of [{ x: 0, y: 300, z: -900 }, { x: 600, y: 120, z: -400 }, { x: -500, y: 500, z: -1500 }]) {
      for (const side of [1, -1] as const) {
        const end = boltPass(from, cam, right, up, side, { x: 0, y: 0, z: 0 })
        // The bolt's closest approach to the camera, along its segment.
        const d = { x: end.x - from.x, y: end.y - from.y, z: end.z - from.z }
        const len2 = d.x * d.x + d.y * d.y + d.z * d.z
        const u = Math.max(0, Math.min(1, ((cam.x - from.x) * d.x + (cam.y - from.y) * d.y + (cam.z - from.z) * d.z) / len2))
        const near = { x: from.x + d.x * u, y: from.y + d.y * u, z: from.z + d.z * u }
        expect(dist(near, cam)).toBeGreaterThan(BOLT.side * 0.95)
        expect(u).toBeLessThan(1) // it runs on past the car
        expect(Math.sign(near.x - cam.x)).toBe(side)
      }
    }
  })

  it('merges storm puffs only', () => {
    const merging = getAllLevels().flatMap((l) => l.enemies.filter((w) => w.merge))
    expect(merging.length).toBeGreaterThan(0)
    for (const w of merging) expect(w.type).toBe('stormPuff')
  })

  it('pays more than the three puffs it ate, and maxScore counts each wave\'s best case', () => {
    expect(SCORE_VALUES.stormPuff + THUNDERHEAD.bonus).toBeGreaterThan(3 * SCORE_VALUES.stormPuff)
    const waves = [{ type: 'stormPuff' as const, count: 12, merge: true }, { type: 'stormPuff' as const, count: 12 }]
    expect(thunderheadBonus(waves)).toBe(THUNDERHEAD.perWave * (THUNDERHEAD.bonus - 2 * SCORE_VALUES.stormPuff))
  })
})
