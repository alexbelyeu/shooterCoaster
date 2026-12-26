import { afterEach, describe, expect, it } from 'vitest'
import { getCollisionTargets } from './CollisionManager'
import { MOVE_SECONDS, SCENERY_REACH, movePose, scenery, sceneryMet, type Move, type MovePose, type Spot } from './scenery.hot'

const spot = (x: number, hitAt = -1): Spot => ({ at: { x, y: 0, z: 0 }, r: 10, hitAt, onHit: () => {} })
const p = (x: number, y: number) => ({ x, y, z: 0 })
/** One step of a bullet, `flown` units from its shot. */
const step = (from: number, to: number, y = 0, flown = 0) => ({ prev: p(from, y), position: p(to, y), travelledPrev: flown, travelled: flown + to - from })
const pose = (move: Move, age: number) => movePose(move, age, {} as MovePose)

afterEach(() => {
  scenery.spots = []
})

describe('scenery that answers a shot (#2688)', () => {
  it('meets the waiting spot a step passes through, however long the step, and no other', () => {
    scenery.spots = [spot(100), spot(300)]
    expect(sceneryMet(step(0, 80), 0)).toBeUndefined()
    expect(sceneryMet(step(250, 500), 0)).toBe(scenery.spots[1])
    expect(sceneryMet(step(0, 500, 11), 0)).toBeUndefined()
  })

  it('takes the rest of a burst for a second after its hit, then no more that run', () => {
    scenery.spots = [spot(100, 5)]
    expect(sceneryMet(step(0, 200), 5.5)).toBe(scenery.spots[0])
    expect(sceneryMet(step(0, 200), 6.5)).toBeUndefined()
  })

  it('is out of reach of a stray shot from far up the track, at any frame rate (#2705)', () => {
    scenery.spots = [spot(100)]
    const flown = SCENERY_REACH - 100
    expect(sceneryMet(step(0, 200, 0, flown), 0)).toBe(scenery.spots[0])
    expect(sceneryMet(step(0, 200, 0, flown + 1), 0)).toBeUndefined()
    expect(sceneryMet(step(90, 104, 0, flown + 91), 0)).toBeUndefined()
  })

  it('behind the target that stopped the bullet is not met; in front of it is (#2705)', () => {
    scenery.spots = [spot(100)]
    expect(sceneryMet(step(0, 200), 0, 0.4)).toBeUndefined()
    expect(sceneryMet(step(0, 200), 0, 0.6)).toBe(scenery.spots[0])
  })

  it('is no collision target, so aim assist, the radar and the hit counts never see it', () => {
    scenery.spots = [spot(100)]
    expect(getCollisionTargets()).toHaveLength(0)
  })

  it('stands at rest until hit', () => {
    for (const move of ['ring', 'tip', 'drop', 'spin', 'swap', 'fly', 'burst'] as const) {
      const { shown, ...turns } = pose(move, -1)
      expect(shown, move).toBe(true)
      for (const v of Object.values(turns)) expect(v, move).toBeCloseTo(0)
    }
  })

  it('leaves each piece as its hit made it', () => {
    expect(Math.abs(pose('ring', MOVE_SECONDS).rx)).toBeLessThan(0.02)
    expect(pose('tip', MOVE_SECONDS).rx).toBeCloseTo(-1.4, 2)
    expect(pose('drop', MOVE_SECONDS).rz).toBeCloseTo(1.3, 2)
    for (const move of ['swap', 'fly', 'burst'] as const) expect(pose(move, MOVE_SECONDS).shown, move).toBe(false)
  })

  it('swaps at once under reduced motion, without the flicker (#2705)', () => {
    const shown = (calm: boolean) => [-1, 0.05, 0.15, 0.25, 0.45].map((age) => movePose('swap', age, {} as MovePose, calm).shown)
    expect(shown(false)).toEqual([true, true, false, true, true])
    expect(shown(true)).toEqual([true, false, false, false, false])
  })
})
