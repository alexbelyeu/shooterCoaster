import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { BLIMP_PRIZE } from '@/levels/scoring'
import { CREW_LOBS } from '@/entities/bosses/blimpTow.hot'
import { shippedLevel } from '@/levels/shippedLevels'
import { ENCORE, BOSS_WIN_HOLD_SECONDS, soonestEnd, towSetDownAt } from '@/levels/bossWin'
import { RUN_SECONDS } from '@/levels/pacing'
import { buildArcTable } from '@/track/arcLength'
import { indexAtT } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel } from '@/track/ridePhysics'
import { FLIGHT, LAST_LEAVES, MIN_GAP, RISE, SIDE, prizeAt, prizeLeaves, prizePlace } from './prizeBalloons.hot'

const all = Array.from({ length: BLIMP_PRIZE.count }, (_, i) => i)
const { track } = shippedLevel('level1')
const table = buildArcTable(createTrackCurve(track))
const setDownAt = towSetDownAt(table, rideModel(track, table), track.mechanics)

describe("the Golden Blimp's prize balloons (#2256)", () => {
  it('pour from the kill to the soonest the run can end, with no gap of 1.5 s, whenever the blimp is beaten', () => {
    // The crew have lobbed some by then (#2359), up to all of `CREW_LOBS`.
    for (const [beatenAt, lobbed] of [[47, 0], [50, 3], [54.4, CREW_LOBS.length], [56, CREW_LOBS.length], [56.9, CREW_LOBS.length]]) {
      const endsAt = soonestEnd(beatenAt, setDownAt)
      const out = all.slice(lobbed).map((i) => beatenAt + prizeLeaves(i, beatenAt, endsAt, lobbed))
      expect(out[0] - beatenAt).toBeLessThan(0.5)
      for (let i = 1; i < out.length; i++) expect(out[i] - out[i - 1]).toBeLessThan(1.5)
      expect(endsAt - out[out.length - 1]).toBeCloseTo(LAST_LEAVES)
    }
  })

  it('reckon with a cleared run (#2275): over its hold after the tow sets the car down, or after a later kill', () => {
    expect(setDownAt).toBeGreaterThan(54)
    expect(setDownAt + BOSS_WIN_HOLD_SECONDS).toBeLessThan(RUN_SECONDS)
    expect(soonestEnd(47, setDownAt)).toBeCloseTo(setDownAt + BOSS_WIN_HOLD_SECONDS)
    expect(soonestEnd(56.5, setDownAt)).toBeCloseTo(56.5 + BOSS_WIN_HOLD_SECONDS)
    expect(soonestEnd(58, setDownAt)).toBe(RUN_SECONDS)
  })

  it('stand in for the encore (#2695): the tow sets the car down with no more than its least time left', () => {
    expect(shippedLevel('level1').mechanics?.encore).toBeUndefined()
    expect(RUN_SECONDS - setDownAt).toBeLessThanOrEqual(ENCORE.leastLeft)
  })

  it('still all leave, one by one, after a late kill', () => {
    const out = all.map((i) => prizeLeaves(i, RUN_SECONDS - 1, RUN_SECONDS))
    for (const i of all.slice(1)) expect(out[i] - out[i - 1]).toBeCloseTo(MIN_GAP)
  })

  it('fly from the hold over to their place, climbing, and on up', () => {
    const from = new Vector3(0, 300, 0)
    const place = new Vector3(100, 80, 400)
    const at = (age: number) => prizeAt(age, from, place, new Vector3())
    expect(at(0).distanceTo(from)).toBeLessThan(1e-9)
    expect(at(FLIGHT).distanceTo(place)).toBeCloseTo(RISE * FLIGHT)
    expect(at(FLIGHT + 1).y - at(FLIGHT).y).toBeCloseTo(RISE)
  })

  it('stream past both sides of the car, never at the rider', () => {
    const t = 0.93
    const a = indexAtT(table, t)
    const car = new Vector3(table.x[a], table.y[a], table.z[a])
    const ahead = new Vector3(table.x[a + 1], table.y[a + 1], table.z[a + 1]).sub(car).setY(0).normalize()
    const sides = all.map((i) => {
      const off = prizePlace(i, table, t, new Vector3()).sub(car)
      return off.x * -ahead.z + off.z * ahead.x
    })
    expect(Math.min(...sides.map(Math.abs))).toBeGreaterThanOrEqual(SIDE - 1)
    expect(sides.filter((s) => s > 0)).toHaveLength(Math.ceil(all.length / 2))
  })
})
