import { describe, expect, it } from 'vitest'
import {
  SHOAL_FLEE, SHOAL_STAGE, awayProgress, createSharkPost, createShoalFish, fleeHeading, huntTarget, postShark, sharkDown, shoalStep,
  type SharkPost, type ShoalFish,
} from './shoalFlee.hot'

/** A live shark at (`x`, `z`) heading (`dirX`, `dirZ`). */
const shark = (x: number, z: number, dirX = 1, dirZ = 0): SharkPost => {
  const s = createSharkPost()
  postShark(s, x, z, dirX, dirZ)
  return s
}
/** Seven fish in a line across x = 0, 50 apart, as `fishShoal` places them (`LevelRegistry.ts`). */
const line = (): ShoalFish[] => Array.from({ length: 7 }, (_, i) => createShoalFish(0, (i - 3) * 50))
/** Steps every fish at each game time in `times`; the stage of each after the last. */
const run = (shoal: ShoalFish[], sharks: SharkPost[], times: number[]) => {
  for (const t of times) for (const f of shoal) shoalStep(f, t, sharks, shoal)
  return shoal.map((f) => f.stage)
}
const frames = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 60) + 1 }, (_, i) => from + i / 60)

describe('shoalFlee (#1614, flees-a-predator)', () => {
  it('waits under while no shark is in reach', () => {
    const shoal = line()
    expect(run(shoal, [shark(-SHOAL_FLEE.reach - 5, 0)], frames(0, 2))).toEqual(Array(7).fill(SHOAL_STAGE.under))
  })

  it('a shark in reach sets off the nearest fish, and the burst ripples out through the whole shoal, nearest first', () => {
    const shoal = line()
    const sharks = [shark(-100, -170)]
    expect(run(shoal, sharks, frames(0, 1))).toEqual(Array(7).fill(SHOAL_STAGE.burst))
    const order = shoal.map((f) => f.burstAt)
    expect(order[0]).toBe(0)
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThanOrEqual(order[i - 1])
    expect(order[6] - order[0]).toBeGreaterThanOrEqual(3 * SHOAL_FLEE.ripple)
    expect(shoal.filter((f) => f.first)).toEqual([shoal[0]])
    // Every fish flees the same shark.
    for (const f of shoal) expect([f.fromX, f.fromZ]).toEqual([-100, -170])
  })

  it('shark shot first: the shoal stays under and slips away, never a target (maxScore counts the line where it bursts: LevelRegistry.test.ts)', () => {
    const shoal = line()
    const s = shark(-300, 0)
    sharkDown(s)
    s.x = 0
    const stages = run(shoal, [s], frames(0, SHOAL_FLEE.waitSeconds + 0.1))
    expect(stages).toEqual(Array(7).fill(SHOAL_STAGE.away))
    expect(shoal.every((f) => f.burstAt < 0)).toBe(true)
    const t = SHOAL_FLEE.waitSeconds + SHOAL_FLEE.awaySeconds + 0.2
    expect(shoal.every((f) => awayProgress(f, t) === 1)).toBe(true)
    // Gone for good: a shark that comes later sets nothing off.
    expect(run(shoal, [shark(0, 0)], [t])).toEqual(Array(7).fill(SHOAL_STAGE.away))
  })

  it('leaps in a fan ahead of the shark: straight on along its path, turned out to each side, no wider than the fan', () => {
    const flee = (x: number, z: number) => {
      const f = createShoalFish(x, z)
      run([f], [shark(0, 0, 1, 0)], [0])
      return fleeHeading(f)
    }
    expect(flee(50, 0)).toBeCloseTo(0)
    expect(flee(50, 60)).toBeGreaterThan(0)
    expect(flee(50, -60)).toBeCloseTo(-flee(50, 60))
    expect(flee(30, 100)).toBeCloseTo(SHOAL_FLEE.fan * (100 / SHOAL_FLEE.fanWidth))
    // Far to one side: the whole fan, never more.
    const f = createShoalFish(0, 500)
    f.stage = SHOAL_STAGE.burst
    f.dirX = 1
    f.dirZ = 0
    expect(fleeHeading(f)).toBeCloseTo(SHOAL_FLEE.fan)
  })

  it('a hunter marks the nearest waiting fish in range, none once the shoal has burst', () => {
    const shoal = line()
    expect(huntTarget(-200, 140, shoal)).toBe(shoal[6])
    expect(huntTarget(-SHOAL_FLEE.huntRange - 10, 0, shoal)).toBeNull()
    run(shoal, [shark(0, 0)], frames(0, 1))
    expect(huntTarget(-200, 140, shoal)).toBeNull()
  })
})
