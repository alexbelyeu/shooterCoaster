import { afterEach, describe, expect, it } from 'vitest'
import { getCollisionTargets } from './CollisionManager'
import { MOVE_SECONDS, movePose, scenery, sceneryMet, type Move, type MovePose, type Spot } from './scenery.hot'

const spot = (x: number, hitAt = -1): Spot => ({ at: { x, y: 0, z: 0 }, r: 10, hitAt, onHit: () => {} })
const p = (x: number, y = 0) => ({ x, y, z: 0 })
const pose = (move: Move, age: number) => movePose(move, age, {} as MovePose)

afterEach(() => {
  scenery.spots = []
})

describe('scenery that answers a shot (#2688)', () => {
  it('meets the waiting spot a step passes through, however long the step, and no other', () => {
    scenery.spots = [spot(100), spot(300)]
    expect(sceneryMet(p(0), p(80), 0)).toBeUndefined()
    expect(sceneryMet(p(250), p(500), 0)).toBe(scenery.spots[1])
    expect(sceneryMet(p(0, 11), p(500, 11), 0)).toBeUndefined()
  })

  it('takes the rest of a burst for a second after its hit, then no more that run', () => {
    scenery.spots = [spot(100, 5)]
    expect(sceneryMet(p(0), p(200), 5.5)).toBe(scenery.spots[0])
    expect(sceneryMet(p(0), p(200), 6.5)).toBeUndefined()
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
})
