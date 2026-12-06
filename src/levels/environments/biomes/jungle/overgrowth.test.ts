import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { tAtLoopDistance } from '@/track/arcLength.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { dragLost, draggedFrames, resetRideDrag, rideDragLost, snagLost, snagRide, snagSpeed } from '@/track/rideDrag.hot'
import { shippedLevel } from '@/levels/shippedLevels'
import { curtainCrossings } from './curtain'
import { segmentHitAt } from '@/combat/projectiles/bulletMotion.hot'
import { CREEPER_CUT } from '@/levels/scoring'
import { CREEPER_SECONDS, OVERGROWTH, SNAG_DRAG, creeperCrossing, creeperGap, creeperGrowth, knotScale, knotTakesHits, placeCreepers } from './overgrowth'

const level = shippedLevel('level8')
const track = level.track
const table = buildArcTable(createTrackCurve(track))
const speeds = rideModel(track, table)
const eye = getTrackDimensions(track).eyeHeight
const creepers = placeCreepers(table, speeds, eye)
const profile = rideProfile(table, speeds, 60)
/** The track t the plan has the car at `s` seconds into the run. */
const tAt = (s: number) => tAtLoopDistance(table, riddenBetween(profile, 0, s))

describe("level 8's Overgrowth (#1415)", () => {
  it('grows its creepers in the valleys: none in the dark passage, behind the falls, in a mechanic, on the helix or in the fight', () => {
    expect(creepers).toHaveLength(CREEPER_SECONDS.length)
    const [inAt, outAt] = curtainCrossings(table).map((c) => table.t[c.index])
    const dark = track.darkSections![0]
    const helix = track.ride === 'v2' ? track.rideV2!.zones!.find((z) => z.speed === 190)!.from : 1
    for (const c of creepers) {
      expect(c.knotT < dark.from - dark.ramp || c.knotT > dark.to).toBe(true)
      expect(c.knotT < inAt || c.knotT > outAt).toBe(true)
      for (const m of track.mechanics ?? []) expect(c.knotT < m.from || c.knotT > m.to).toBe(true)
      expect(c.knotT).toBeLessThan(helix)
    }
    expect(creepers.filter((c) => c.knotT < dark.from)).toHaveLength(3)
    expect(creepers.filter((c) => c.knotT > outAt)).toHaveLength(2)
    expect(CREEPER_SECONDS[CREEPER_SECONDS.length - 1] + SNAG_DRAG.cap).toBeLessThan(level.boss!.at)
  })

  it('starts each one growing `lead` seconds of ride ahead of the car, its knot over the rails at eye height', () => {
    for (const [i, c] of creepers.entries()) {
      expect(c.growT).toBeCloseTo(tAt(CREEPER_SECONDS[i] - OVERGROWTH.lead), 6)
      expect(c.knotT).toBeCloseTo(tAt(CREEPER_SECONDS[i]), 6)
      expect(c.y - c.railY).toBeCloseTo(OVERGROWTH.knotUp * eye)
      expect(Math.hypot(c.rightX, c.rightZ)).toBeCloseTo(1)
    }
    for (let i = 1; i < creepers.length; i++) expect(creepers[i].growT).toBeGreaterThan(creepers[i - 1].knotT)
  })

  it('tells when the car passes the grow point and the knot, and nothing on a new run', () => {
    const c = creepers[0]
    expect(creeperCrossing(c, c.growT - 1e-4, c.growT + 1e-4)).toBe('grow')
    expect(creeperCrossing(c, c.knotT - 1e-4, c.knotT)).toBe('reach')
    expect(creeperCrossing(c, c.growT + 1e-4, c.knotT - 1e-4)).toBeNull()
    expect(creeperCrossing(c, c.knotT + 1e-4, 0)).toBeNull()
  })

  it('unrolls, shows its knot from halfway across, and opens from the knot when cut or torn', () => {
    expect(creeperGrowth(0)).toBe(0)
    expect(creeperGrowth(OVERGROWTH.grow)).toBe(1)
    expect(knotScale(0.5)).toBe(0)
    expect(knotScale(0.75)).toBe(1)
    expect(creeperGap(OVERGROWTH.whip, false)).toBe(1)
    expect(creeperGap(OVERGROWTH.tear, true)).toBe(1)
    expect(creeperGap(OVERGROWTH.tear, false)).toBeLessThan(1)
  })
  it('stops taking hits before the seat reaches the knot, so only a shot aimed at it cuts it', () => {
    const hit = OVERGROWTH.hitRadius * eye
    // The seat rides through the knot: at the knot the camera sits inside its hit sphere, where any shot would hit it.
    for (const c of creepers) {
      expect(Math.abs(c.y - (c.railY + eye))).toBeLessThan(hit)
      expect(knotTakesHits(0, c.y - (c.railY + eye), 0, eye)).toBe(false)
    }
    // It drops out well before the camera enters the sphere: from there a shot 35° off the knot misses it.
    const from = OVERGROWTH.aimFrom * eye
    expect(knotTakesHits(from + 0.01, 0, 0, eye)).toBe(true)
    expect(knotTakesHits(hit * 1.5, 0, 0, eye)).toBe(false)
    const off = (35 * Math.PI) / 180
    const far = 4 * from
    expect(segmentHitAt(0, 0, 0, far * Math.cos(off), far * Math.sin(off), 0, from + 0.01, 0, 0, hit * hit)).toBe(-1)
    expect(segmentHitAt(0, 0, 0, far, 0, 0, from + 0.01, 0, 0, hit * hit)).toBeGreaterThanOrEqual(0)
  })
})

describe('a snag drags the car (#1415)', () => {
  it("cuts the plan's speed by `depth` at once and eases back to it over `seconds`", () => {
    expect(snagSpeed(0, SNAG_DRAG)).toBeCloseTo(1 - SNAG_DRAG.depth)
    expect(snagSpeed(SNAG_DRAG.seconds / 2, SNAG_DRAG)).toBeCloseTo(1 - SNAG_DRAG.depth / 4)
    expect(snagSpeed(SNAG_DRAG.seconds, SNAG_DRAG)).toBe(1)
    expect(snagSpeed(5, SNAG_DRAG)).toBe(1)
    expect(snagLost(SNAG_DRAG.seconds, SNAG_DRAG)).toBeCloseTo((SNAG_DRAG.depth * SNAG_DRAG.seconds) / 3)
    expect(snagLost(10, SNAG_DRAG)).toBeCloseTo(0.327, 3)
  })

  it('loses at most `cap` seconds of ride a run, every creeper missed', () => {
    const ages = CREEPER_SECONDS.map(() => 10)
    expect(ages.length * snagLost(10, SNAG_DRAG)).toBeGreaterThan(SNAG_DRAG.cap)
    expect(dragLost(ages, ages.length, SNAG_DRAG)).toBe(SNAG_DRAG.cap)
    expect(dragLost(ages, 1, SNAG_DRAG)).toBeCloseTo(snagLost(10, SNAG_DRAG))
  })

  it('takes what the snags cost out of the ride step, frame by frame, and resets', () => {
    resetRideDrag()
    expect(draggedFrames(1)).toBe(1)
    snagRide(SNAG_DRAG)
    const first = draggedFrames(1)
    expect(first).toBeCloseTo(1 - SNAG_DRAG.depth, 1)
    let ridden = first
    for (let f = 1; f < 120; f++) ridden += draggedFrames(1)
    expect((120 - ridden) / 60).toBeCloseTo(snagLost(SNAG_DRAG.seconds, SNAG_DRAG), 5)
    expect(rideDragLost()).toBeCloseTo(snagLost(SNAG_DRAG.seconds, SNAG_DRAG), 5)
    for (let i = 0; i < CREEPER_SECONDS.length; i++) snagRide(SNAG_DRAG)
    for (let f = 0; f < 120; f++) draggedFrames(1)
    expect(rideDragLost()).toBe(SNAG_DRAG.cap)
    expect(draggedFrames(1)).toBe(1)
    resetRideDrag()
    expect(rideDragLost()).toBe(0)
  })
})

describe('creeper count', () => {
  it('matches the score bound\'s count (scoring.ts keeps it so shared code needn\'t import this module)', () => {
    expect(CREEPER_SECONDS.length).toBe(CREEPER_CUT.count)
  })
})
