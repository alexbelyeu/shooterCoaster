import { describe, expect, it } from 'vitest'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel } from '@/track/ridePhysics'
import { planTimeAt } from '@/track/rideV2.hot'
import { GYM_LEVEL_TRACK, GYM_LEVEL_WALLS } from './gymLevel'
import { CATCH, canCatch, catchSite, catchStage } from './theCatch'
import { HANG, catchPose, fallDrop, newCatchPose } from './theCatch.hot'

const table = buildArcTable(createTrackCurve(GYM_LEVEL_TRACK))
const plan = rideModel(GYM_LEVEL_TRACK, table).plan!
const site = catchSite(table, plan, GYM_LEVEL_WALLS)!
const pose = (sinceFall: number, caughtAt = Number.NaN) => ({ ...catchPose(sinceFall, caughtAt, site.floorDrop, newCatchPose()) })

describe('the catch (#1393)', () => {
  it('sits on Alaska above the car on the wall ride, and opens as the car climbs it, before the dyno', () => {
    expect(site).not.toBeNull()
    expect(site.climber.y).toBeGreaterThan(table.y[0])
    const jump = GYM_LEVEL_TRACK.mechanics!.find((m) => m.kind === 'jumpGap')!
    expect(site.openS).toBeLessThan(jump.from * table.length)
    expect(planTimeAt(plan, site.openS)).toBeCloseTo(CATCH.at, 1)
    // The quickdraw over the climber on their bolt line, both on the face toward the car.
    expect(site.quickdraw.y).toBeGreaterThan(site.climber.y)
    expect(site.normal.z).toBeLessThan(0)
  })

  it('is null without a ride plan or a wall beside the car', () => {
    expect(catchSite(table, undefined, GYM_LEVEL_WALLS)).toBeNull()
    expect(catchSite(table, plan, [])).toBeNull()
  })

  it('can be caught only in its window', () => {
    expect(canCatch(-0.01)).toBe(false)
    expect(canCatch(0)).toBe(true)
    expect(canCatch(CATCH.windowS - 0.01)).toBe(true)
    expect(canCatch(CATCH.windowS)).toBe(false)
    expect(CATCH.windowS).toBeCloseTo(1.5, 5)
  })

  it('goes waiting, falling, then caught or lowered', () => {
    expect(catchStage(-1, Number.NaN)).toBe('waiting')
    expect(catchStage(0.5, Number.NaN)).toBe('falling')
    expect(catchStage(CATCH.windowS + 0.1, Number.NaN)).toBe('lowered')
    expect(catchStage(0.5, 0.8)).toBe('falling')
    expect(catchStage(0.9, 0.8)).toBe('caught')
    expect(catchStage(10, 0.8)).toBe('caught')
  })

  it('caught: hangs on the quickdraw upside down out over the car, gives a thumbs-up, then is lowered off', () => {
    const hung = pose(0.8 + 1.5, 0.8)
    expect(hung.flip).toBeCloseTo(Math.PI, 5)
    expect(hung.thumbs).toBe(true)
    expect(hung.out).toBeCloseTo(HANG.out, 5)
    expect(hung.ropeFrom).toBe(CATCH.drawBelow)
    expect(hung.drop).toBeGreaterThan(CATCH.drawBelow)
    expect(hung.drop).toBeLessThan(fallDrop(0.8) + HANG.bounce + 1)
    // Settled on the rope, well short of where the fall would have taken them by now.
    expect(hung.drop).toBeLessThan(fallDrop(2.3))
    expect(pose(0.8 + HANG.hangS + 2, 0.8).flip).toBeCloseTo(0, 5)
  })

  it('missed: the auto-belay lowers them slowly to the mats, never a fall to the floor', () => {
    let last = pose(0).drop
    let fastest = 0
    let t = 0
    for (; pose(t).visible; t += 0.05) {
      const d = pose(t).drop
      fastest = Math.max(fastest, (d - last) / 0.05)
      last = d
      expect(pose(t).flip).toBe(0)
    }
    // Never faster than a slow lower (a free fall from the top would be over 400 units a second by the mats).
    expect(fastest).toBeLessThan(100)
    expect(t).toBeGreaterThan(5)
    // Gone once their feet are on the mats.
    expect(last).toBeLessThanOrEqual(site.floorDrop)
  })
})
