import { describe, expect, it } from 'vitest'
import { REPAIR, addedBy, computeMaxScore, SCORE_VALUES } from '@/levels/scoring'
import {
  REBUILT_FLICKER, REPAIR_CREW, REPAIR_STAGE, busy, callRepair, createRepairer, finishRepair, postRepairer, rebuiltShows,
  repairPose, scrapRepair, type Repairer,
} from './botRepair.hot'

/** A drone shadowing from over (`x`, 0, `z`), posted there. */
const drone = (x: number, z: number): Repairer => {
  const r = createRepairer()
  r.homeX = x
  r.homeY = REPAIR_CREW.hover
  r.homeZ = z
  postRepairer(r, x, REPAIR_CREW.hover, z)
  return r
}
const pose = { x: 0, y: 0, z: 0 }

describe('repair drones rebuild downed billboard bots (#1613)', () => {
  it('the nearest free drone within reach takes the job; one out of reach or not yet posted does not', () => {
    const near = drone(100, 0)
    const nearer = drone(50, 0)
    const far = drone(REPAIR_CREW.reach + 10, 0)
    const entering = createRepairer()
    expect(callRepair(0, 0, 0, 0, [near, far, entering, nearer])).toBe(nearer)
    expect(busy(nearer, 0) && !busy(near, 0)).toBe(true)
    expect(callRepair(0, 0, 0, 0, [far, entering])).toBeNull()
  })

  it('a drone already climbing out takes no job, so it never drops back down when one ends', () => {
    const leaving = drone(50, 0)
    leaving.leaving = true
    const stays = drone(100, 0)
    expect(callRepair(0, 0, 0, 0, [leaving, stays])).toBe(stays)
    expect(callRepair(0, 0, 0, 1, [leaving])).toBeNull()
    expect(leaving.kits).toBe(REPAIR.kits)
  })

  it('flies to the wreck, mends over it for `seconds`, rebuilds the bot once, then flies home', () => {
    const r = drone(200, 0)
    callRepair(0, 10, 0, 1, [r])
    expect(repairPose(r, 1.1, pose)).toBe(REPAIR_STAGE.fly)
    expect(repairPose(r, r.arriveAt + 0.1, pose)).toBe(REPAIR_STAGE.mend)
    expect(pose).toEqual({ x: 0, y: 10 + REPAIR_CREW.over, z: 0 })
    expect(r.doneAt - r.arriveAt).toBe(REPAIR_CREW.seconds)
    expect(finishRepair(r, r.doneAt - 0.01)).toBe(false)
    expect(finishRepair(r, r.doneAt)).toBe(true)
    expect(finishRepair(r, r.doneAt + 0.1)).toBe(false)
    expect(repairPose(r, r.doneAt + 0.01, pose)).toBe(REPAIR_STAGE.back)
    expect(repairPose(r, r.backAt, pose)).toBe(REPAIR_STAGE.shadow)
    expect(pose).toEqual({ x: 200, y: REPAIR_CREW.hover, z: 0 })
  })

  it('a busy drone takes no second job until home, and one with no kits left takes none', () => {
    const r = drone(0, 0)
    callRepair(0, 0, 0, 0, [r])
    expect(callRepair(10, 0, 0, 0.5, [r])).toBeNull()
    expect(callRepair(10, 0, 0, r.backAt, [r])).toBe(r)
    expect(r.kits).toBe(REPAIR.kits - 2)
    expect(callRepair(10, 0, 0, r.backAt + 10, [r])).toBe(REPAIR.kits > 2 ? r : null)
  })

  it('shot mid-job, the drone drops the repair (the bot stays down) and answers nothing more', () => {
    const r = drone(0, 0)
    callRepair(0, 0, 0, 0, [r])
    expect(scrapRepair(r, r.arriveAt + 0.5)).toBe(true)
    expect(finishRepair(r, r.doneAt)).toBe(false)
    expect(callRepair(0, 0, 0, r.backAt + 1, [r])).toBeNull()
  })

  it('shot after the rebuild or with no job, nothing is dropped', () => {
    const idle = drone(0, 0)
    expect(scrapRepair(idle, 5)).toBe(false)
    const done = drone(0, 0)
    callRepair(0, 0, 0, 0, [done])
    finishRepair(done, done.doneAt)
    expect(scrapRepair(done, done.doneAt + 0.1)).toBe(false)
  })

  it('a rebuilt bot is dark as it stands, flickers, then stays lit', () => {
    expect(rebuiltShows(0)).toBe(false)
    expect(rebuiltShows(REBUILT_FLICKER[0])).toBe(true)
    expect(rebuiltShows(REBUILT_FLICKER[1])).toBe(false)
    expect(rebuiltShows(REBUILT_FLICKER[REBUILT_FLICKER.length - 1] + 1)).toBe(true)
  })

  it("maxScore counts a bot wave's crew and every bot their kits can rebuild, once", () => {
    const wave = { type: 'billboardBot' as const, count: 5, repairCrew: 2 }
    expect(addedBy(wave)).toEqual([{ type: 'repairDrone', count: 2 }, { type: 'billboardBot', count: 2 * REPAIR.kits }])
    expect(computeMaxScore([wave])).toBe(5 * SCORE_VALUES.billboardBot + 2 * SCORE_VALUES.repairDrone + 2 * REPAIR.kits * SCORE_VALUES.billboardBot)
  })
})
