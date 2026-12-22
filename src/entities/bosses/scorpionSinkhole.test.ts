import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { BOSS_KILL_HOLD_SECONDS } from '@/levels/bossWin'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { FALL, fallLift, fallPitch, offSinkhole, SINKHOLE, sinkholeHeight, sinkholeOpen, sinkholePerch } from './scorpionSinkhole'

const D = 180 / Math.PI

describe('scorpionSinkhole', () => {
  const track = shippedLevel('level2').track
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const profile = rideProfile(table, rideModel(track, table), 70)
  const rate = (profile.length - 1) / 70
  const at = (s: number) => {
    const t = Math.min(1, profile[Math.round(s * rate)] / table.length)
    const p = curve.getPointAt(t).clone()
    const q = curve.getPointAt(Math.min(1, t + 0.002))
    return { p, fx: q.x - p.x, fz: q.z - p.z }
  }

  it('keeps ground clutter off its mouth and lip', () => {
    expect(offSinkhole({ x: SINKHOLE.x + 8, z: SINKHOLE.z })).toBe(false)
    expect(offSinkhole({ x: SINKHOLE.x, z: SINKHOLE.z + SINKHOLE.radius + SINKHOLE.lip - 1 })).toBe(false)
    expect(offSinkhole({ x: SINKHOLE.x, z: SINKHOLE.z + SINKHOLE.radius + SINKHOLE.lip + 1 })).toBe(true)
  })

  it('keeps the funnel and its lip off the rails', () => {
    let nearest = Infinity
    for (let i = 0; i <= 4000; i++) {
      const p = curve.getPointAt(i / 4000)
      nearest = Math.min(nearest, Math.hypot(p.x - SINKHOLE.x, p.z - SINKHOLE.z))
    }
    expect(nearest).toBeGreaterThan(SINKHOLE.radius + SINKHOLE.lip + 20)
  })

  it('puts the stinger ahead of the rider from the earliest dive (diveFromT) through the final lift to 51.5 s', () => {
    // The earliest the stinger can stand in the throat: the ride reaches `diveFromT` and the dive takes `diveS`.
    let diveAt = 0
    while (profile[Math.round(diveAt * rate)] / table.length < SINKHOLE.diveFromT) diveAt += 0.05
    expect(diveAt, 'the dive can start no sooner than the final lift').toBeGreaterThan(43)
    const perch = { x: 0, z: 0 }
    let worst = 0
    for (let s = diveAt + SINKHOLE.diveS; s <= 51.5; s += 0.25) {
      const { p, fx, fz } = at(s)
      sinkholePerch(perch, p.x, p.z, fx, fz)
      const dx = perch.x - p.x
      const dz = perch.z - p.z
      const cos = (fx * dx + fz * dz) / (Math.hypot(fx, fz) * Math.hypot(dx, dz))
      worst = Math.max(worst, Math.acos(Math.min(1, cos)) * D)
    }
    // Inside a 16:9 frame's ~56° half width, with the frame's margin.
    expect(worst).toBeLessThan(48)
  })

  it('keeps the perch in the throat', () => {
    const perch = { x: 0, z: 0 }
    sinkholePerch(perch, SINKHOLE.x + 900, SINKHOLE.z, 0, 1)
    expect(Math.hypot(perch.x - SINKHOLE.x, perch.z - SINKHOLE.z)).toBeCloseTo(SINKHOLE.slide)
    sinkholePerch(perch, SINKHOLE.x + 900, SINKHOLE.z + 20, -1, 0)
    expect(Math.hypot(perch.x - SINKHOLE.x, perch.z - SINKHOLE.z)).toBeCloseTo(20)
  })

  it('opens from the dive and fills in after the kill', () => {
    expect(sinkholeOpen(-1, -1)).toBe(0)
    expect(sinkholeOpen(0, -1)).toBe(0)
    expect(sinkholeOpen(SINKHOLE.openS, -1)).toBe(1)
    expect(sinkholeOpen(10, 0)).toBe(1)
    expect(sinkholeOpen(10, BOSS_KILL_HOLD_SECONDS), 'the hole is still there as the run ends').toBe(1)
    expect(sinkholeOpen(10, FALL.goneS + SINKHOLE.collapseS)).toBe(0)
  })

  it('throws the beaten scorpion up, then drags it under, still going 1.5 s after the kill (#2322)', () => {
    expect(fallLift(FALL.heaveS)).toBeCloseTo(FALL.up)
    expect(fallLift(1.5)).toBeLessThan(fallLift(1))
    expect(fallLift(1.5)).toBeGreaterThan(FALL.up - FALL.down)
    expect(fallLift(FALL.goneS)).toBeCloseTo(FALL.up - FALL.down)
    expect(fallPitch(0)).toBeGreaterThan(0)
    expect(fallPitch(FALL.goneS)).toBeLessThan(-0.8)
  })

  it('shapes a funnel down to its depth, back to the ground at the mouth, a lip beyond', () => {
    expect(sinkholeHeight(0, 1)).toBeCloseTo(-SINKHOLE.depth)
    expect(sinkholeHeight(0, 0)).toBeCloseTo(0)
    expect(sinkholeHeight(SINKHOLE.radius, 1)).toBeCloseTo(0)
    expect(sinkholeHeight(SINKHOLE.radius + SINKHOLE.lip / 2, 1)).toBeCloseTo(SINKHOLE.lipHeight)
    expect(sinkholeHeight(SINKHOLE.radius + SINKHOLE.lip, 1)).toBeCloseTo(0)
    expect(sinkholeHeight(SINKHOLE.radius / 2, 1)).toBeLessThan(sinkholeHeight(SINKHOLE.radius * 0.75, 1))
  })
})
