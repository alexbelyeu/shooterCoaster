import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { getTrackDimensions } from '@/track/trackDimensions'
import { withTunnels } from '@/track/setPieces'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { BLIMP_LAYOUT } from '@/entities/bosses/bossSpecs'
import { RUNAWAY, RUNAWAY_WHEEL, runawayRoll } from './runawayWheel'
import { rollPhase, wheelPose, type WheelPose } from './runawayWheel.hot'
import { FLYOVER, blimpFlyover, newFlyoverPose } from './blimpFlyover'
import { flyoverPose } from './blimpFlyover.hot'

const level = shippedLevel('level1')
const curve = createTrackCurve(level.track)
const table = withTunnels(buildArcTable(curve), level.track.tunnels, getTrackDimensions(level.track).trackScale)
const heightFn = createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t)))
const groundFn = createTerrainSurface(heightFn, getTerrainMeshSize('themePark'))
const speeds = rideModel(level.track, table)
const flyover = blimpFlyover(table, speeds, groundFn)
const roll = runawayRoll(table, speeds, [])
const profile = rideProfile(table, speeds, 60)
const at = (seconds: number) => flyoverPose(flyover, riddenAt(profile, seconds), newFlyoverPose())

/** Degrees off the rider's heading, in plan, to the hull's middle at `seconds`. */
function offHeading(seconds: number): number {
  const p = at(seconds)
  const t = tAtDistance(table, riddenAt(profile, seconds))
  const seat = curve.getPointAt(t)
  const ahead = curve.getTangentAt(t)
  const mid = BLIMP_LAYOUT.hullX
  const dx = p.at.x + Math.cos(p.yaw) * mid - seat.x
  const dz = p.at.z - Math.sin(p.yaw) * mid - seat.z
  const a = Math.atan2(dz, dx) - Math.atan2(ahead.z, ahead.x)
  return Math.abs((Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI)
}

describe("the Golden Blimp's distant pass (#1463)", () => {
  it('holds the wheel by its top on the stand from the catch until the snap, high over it', () => {
    const top = wheelPose(roll, rollPhase(roll, riddenAt(profile, RUNAWAY.snapSeconds - 0.05)), groundFn, {} as WheelPose)
    for (const s of [FLYOVER.catchSeconds + 0.05, RUNAWAY.snapSeconds - 0.05]) {
      const p = at(s)
      expect(p.end.x).toBeCloseTo(top.x, 5)
      expect(p.end.y).toBeCloseTo(top.y + RUNAWAY_WHEEL.radius, 5)
      expect(p.end.z).toBeCloseTo(top.z, 5)
      expect(p.hook.y - p.end.y).toBeGreaterThanOrEqual(FLYOVER.drop)
      expect(Math.hypot(p.hook.x - top.x, p.hook.z - top.z)).toBeLessThan(FLYOVER.trail + FLYOVER.speed)
    }
  })

  it('trails its line free onto the wheel at the catch, and it parts at the snap', () => {
    const before = at(FLYOVER.catchSeconds - 0.02)
    expect(before.end.distanceTo(before.hook)).toBeCloseTo(
      Math.hypot(FLYOVER.trail, FLYOVER.drop),
      3,
    )
    expect(before.end.distanceTo(flyover.snag)).toBeLessThan(10)
    const parted = at(RUNAWAY.snapSeconds + FLYOVER.recoilSeconds + 0.1)
    expect(parted.end.distanceTo(parted.hook)).toBeCloseTo(
      FLYOVER.stub * Math.hypot(FLYOVER.trail, FLYOVER.drop),
      3,
    )
  })

  it('comes on and goes out of the rider’s view, in it at 24 and 26 s on the way in and at 34 s on the way out (the snag itself is behind the rider), and is gone before the boss', () => {
    expect(at(FLYOVER.appearSeconds - 0.1).visible).toBe(false)
    expect(at(FLYOVER.goneSeconds).visible).toBe(false)
    expect(FLYOVER.goneSeconds).toBeLessThan(level.boss?.at ?? 0)
    expect(offHeading(FLYOVER.appearSeconds)).toBeGreaterThan(70)
    expect(offHeading(FLYOVER.goneSeconds - 0.1)).toBeGreaterThan(62)
    for (const s of [24, 26, 34]) {
      expect(at(s).visible).toBe(true)
      expect(offHeading(s)).toBeLessThan(56)
    }
  })

  it('comes back low across the second lift on the way in to the fight (#2466): over the rails, off the view as it turns up', () => {
    expect(offHeading(FLYOVER.returnSeconds - 0.02)).toBeGreaterThan(56)
    expect(offHeading(FLYOVER.returnSeconds)).toBeGreaterThan(56)
    expect(offHeading(FLYOVER.overSeconds)).toBeLessThan(30)
    // The gondola's keel, 40 over the hook, clears every rail it passes and the rider's head.
    let highest = 0
    for (let i = 0; i < table.count; i++) if (Math.abs(table.x[i] - FLYOVER.over.x) < 80 && table.z[i] < 900) highest = Math.max(highest, table.y[i])
    const p = at(FLYOVER.overSeconds)
    expect(Math.min(p.hook.y, p.end.y)).toBeGreaterThan(0)
    expect(p.hook.y).toBeGreaterThan(highest + getTrackDimensions(level.track).eyeHeight + 5)
  })
})
