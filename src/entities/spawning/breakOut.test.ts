import { describe, expect, it } from 'vitest'
import { placeBreakOut, secondsToRide, type BreakOutSlot } from './breakOut'
import type { RideAhead } from './spawnPlacement'

/** A rider at 200 units a second. */
const ride: RideAhead = { entry: 0, window: 0, trackScale: 1, riddenAfter: (t) => 200 * t }
const at = (breakS: number): BreakOutSlot => ({ from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, breakS })

describe('placeBreakOut (#1382: a wave out of the walls)', () => {
  it('times each member to break out as the rider reaches its slot', () => {
    expect(secondsToRide(ride, 300)).toBeCloseTo(1.5, 3)
    expect(secondsToRide(ride, -50)).toBe(0)
    const placed = placeBreakOut([at(1400), at(1000), at(1200)], 900, 3, ride)
    expect(placed.map((p) => p.slot)).toEqual([1, 2, 0])
    expect(placed.map((p) => p.after)).toEqual([expect.closeTo(0.5, 3), expect.closeTo(1.5, 3), expect.closeTo(2.5, 3)])
  })

  it('takes the slots the rider comes to next, breaking out at once from one it has just passed', () => {
    const slots = [at(1000), at(1200), at(1400), at(1600)]
    const placed = placeBreakOut(slots, 1100, 2, ride)
    expect(placed.map((p) => p.slot)).toEqual([0, 1])
    expect(placed[0].after).toBe(0)
    // Past them all: the last ones, at once.
    expect(placeBreakOut(slots, 5000, 2, ride)).toEqual([{ slot: 2, after: 0 }, { slot: 3, after: 0 }])
  })
})
