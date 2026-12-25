import { describe, expect, it } from 'vitest'
import { SHOAL_FLEE, SHOAL_PATCH, createShoalFish, createShoalPatch, fleeHeading, huntTarget, scareShoal, shoalPatch, shoalStep, type ShoalFish } from './shoalFlee.hot'

/** A swimming shark at (`x`, `z`) heading (`dirX`, `dirZ`). */
type Shark = [number, number, number, number]
const shark = (x: number, z: number, dirX = 1, dirZ = 0): Shark => [x, z, dirX, dirZ]
/** Seven fish in a line across x = 0, 50 apart, as `fishShoal` places them (`configs/level3.ts`). */
const line = (): ShoalFish[] => Array.from({ length: 7 }, (_, i) => createShoalFish(0, (i - 3) * 50))
/** Steps every fish at each game time in `times`; the stage of each after the last. */
const run = (shoal: ShoalFish[], sharks: Shark[], times: number[]) => {
  for (const t of times) {
    for (const [x, z, dx, dz] of sharks) scareShoal(x, z, dx, dz, t, shoal)
    for (const f of shoal) shoalStep(f, t, shoal)
  }
  return shoal.map((f) => f.stage)
}
const frames = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 60) + 1 }, (_, i) => from + i / 60)

describe('shoalFlee (#1614, flees-a-predator)', () => {
  it('waits under while no shark is in reach', () => {
    const shoal = line()
    expect(run(shoal, [shark(-SHOAL_FLEE.reach - 5, 0)], frames(0, 2))).toEqual(Array(7).fill('wait'))
  })

  it('a shark in reach sets off the nearest fish, and the burst ripples out through the whole shoal, nearest first', () => {
    const shoal = line()
    const sharks = [shark(-100, -170)]
    expect(run(shoal, sharks, frames(0, 1))).toEqual(Array(7).fill('go'))
    const order = shoal.map((f) => f.burstAt)
    expect(order[0]).toBe(0)
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThanOrEqual(order[i - 1])
    expect(order[6] - order[0]).toBeGreaterThanOrEqual(3 * SHOAL_FLEE.ripple)
    for (const f of shoal) expect([f.fromX, f.fromZ]).toEqual([-100, -170])
  })

  it('shark shot first: the shoal stays under and is gone, never a target (maxScore counts the line where it bursts: LevelRegistry.test.ts)', () => {
    const shoal = line()
    const stages = run(shoal, [], frames(0, SHOAL_FLEE.waitSeconds + 0.1))
    expect(stages).toEqual(Array(7).fill('gone'))
    expect(shoal.every((f) => f.burstAt < 0)).toBe(true)
    const t = SHOAL_FLEE.waitSeconds + 1
    expect(run(shoal, [shark(0, 0)], [t])).toEqual(Array(7).fill('gone'))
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
    const f = createShoalFish(0, 500)
    f.stage = 'go'
    f.dirX = 1
    f.dirZ = 0
    expect(fleeHeading(f)).toBeCloseTo(SHOAL_FLEE.fan)
  })

  it('a hunter marks the nearest waiting fish, none once the shoal has burst', () => {
    const shoal = line()
    expect(huntTarget(-200, 140, shoal)).toBe(shoal[6])
    run(shoal, [shark(0, 0)], frames(0, 1))
    expect(huntTarget(-200, 140, shoal)).toBeNull()
  })

  it('one shimmer per shoal: round the waiting fish, along their line, shrinking as they burst and over their last second, gone with them (#1921)', () => {
    const shoal = line()
    const patch = createShoalPatch()
    expect(shoalPatch(shoal, 0, patch).long).toBe(0)
    run(shoal, [], [0])
    shoalPatch(shoal, 1, patch)
    expect([patch.x, patch.z]).toEqual([0, 0])
    expect(Math.abs(Math.cos(patch.angle))).toBeCloseTo(0)
    expect(patch.long).toBeCloseTo(150 + SHOAL_PATCH.pad)
    expect(patch.wide).toBe(SHOAL_PATCH.wide)
    run(shoal, [], [SHOAL_FLEE.waitSeconds - 0.5])
    expect(shoalPatch(shoal, SHOAL_FLEE.waitSeconds - 0.5, patch).wide).toBeCloseTo(SHOAL_PATCH.wide / 2)
    run(shoal, [], [SHOAL_FLEE.waitSeconds])
    expect(shoalPatch(shoal, SHOAL_FLEE.waitSeconds, patch).long).toBe(0)

    const scared = line()
    run(scared, [], [0])
    scareShoal(0, -200, 1, 0, 1, scared)
    shoalPatch(scared, 1, patch)
    expect([patch.x, patch.z]).toEqual([0, 50])
    expect(patch.long).toBeCloseTo(100 + SHOAL_PATCH.pad)
  })
})
