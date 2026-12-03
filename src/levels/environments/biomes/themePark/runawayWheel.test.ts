import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { getTrackDimensions } from '@/track/trackDimensions'
import { withTunnels } from '@/track/setPieces'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import { planThemePark } from './layout'
import { RIDES } from './parkSpec'
import { REST_CAROUSEL, RUNAWAY, RUNAWAY_WHEEL, WHEEL_HALF_WIDTH, runawayRoll } from './runawayWheel'
import { STRIKER } from './ringTheBell'
import { rollPhase, stallTip, wheelPose, type WheelPose } from './runawayWheel.hot'

const level = shippedLevel('level1')
const curve = createTrackCurve(level.track)
const table = withTunnels(buildArcTable(curve), level.track.tunnels, getTrackDimensions(level.track).trackScale)
const heightFn = createHeightFunction('themePark', sampleTrackPath((t) => curve.getPointAt(t)))
const groundFn = createTerrainSurface(heightFn, getTerrainMeshSize('themePark'))
const layout = planThemePark(table, heightFn, groundFn)
const speeds = rideModel(level.track, table)
const roll = runawayRoll(table, speeds, layout.stalls)
const profile = rideProfile(table, speeds, 60)
const r = RUNAWAY_WHEEL.radius
const phaseAt = (seconds: number) => rollPhase(roll, riddenAt(profile, seconds))
const pose = {} as WheelPose

/** Plan distance from (x, z) to the wheel's plane as it stands: the segment its rim spans, hub ± radius along its heading. */
function toWheel(p: WheelPose, x: number, z: number): number {
  const dx = -Math.cos(p.yaw)
  const dz = Math.sin(p.yaw)
  const along = Math.max(-r, Math.min(r, (x - p.x) * dx + (z - p.z) * dz))
  return Math.hypot(x - (p.x + dx * along), z - (p.z + dz * along))
}

/** Its pose every few units of its roll, from the snap to rest. */
const rolled: WheelPose[] = []
for (let u = 0; u <= 1.0001; u += 0.005) rolled.push({ ...wheelPose(roll, u, groundFn, pose) })

describe('the Runaway Wheel (#1372)', () => {
  it('gives at 30 s and comes to rest against the carousel by 40 s', () => {
    expect(phaseAt(RUNAWAY.snapSeconds)).toBeCloseTo(0, 5)
    expect(wheelPose(roll, phaseAt(29.5), groundFn, pose).travel).toBe(0)
    // Rolling a second after the snap, most of the way by 37 s, and at rest by 40 s.
    expect(wheelPose(roll, phaseAt(31), groundFn, pose).travel).toBeGreaterThan(5)
    expect(wheelPose(roll, phaseAt(37), groundFn, pose).travel).toBeGreaterThan(0.6 * roll.path.length)
    expect(wheelPose(roll, phaseAt(40), groundFn, pose).travel).toBe(roll.path.length)
    const rest = wheelPose(roll, 1, groundFn, pose)
    const gap = toWheel(rest, REST_CAROUSEL.x, REST_CAROUSEL.z)
    expect(Math.hypot(rest.x - REST_CAROUSEL.x, rest.z - REST_CAROUSEL.z)).toBeLessThan(REST_CAROUSEL.radius + 1.3 * r)
    expect(gap).toBeLessThan(REST_CAROUSEL.radius)
  })

  it('rolls on its rim: spin is travel over radius, the hub a radius over the ground', () => {
    for (const p of rolled.filter((q) => q.fold === 1)) {
      expect(p.spin).toBeCloseTo(p.travel / r, 6)
      expect(p.y - groundFn(p.x, p.z)).toBeCloseTo(r + 1.5, 6)
    }
  })

  it('clears every pass of the track and its towers, the other rides, the High Striker and the station', () => {
    // Every track sample in plan, whatever its height: a pass above the wheel still has towers down to the ground. On its
    // stand it is the first drop's near miss (30 units); it only swings away from there.
    const nearest = (poses: WheelPose[]) => {
      let d = Infinity
      for (const p of poses) for (let i = 0; i < table.count; i += 4) d = Math.min(d, toWheel(p, table.x[i], table.z[i]))
      return d
    }
    expect(nearest(rolled)).toBeGreaterThan(29)
    expect(nearest(rolled.filter((p) => p.fold === 1))).toBeGreaterThan(60)
    for (const ride of RIDES.filter((q) => q !== RUNAWAY_WHEEL && q !== REST_CAROUSEL)) {
      for (const p of rolled) expect(toWheel(p, ride.x, ride.z)).toBeGreaterThan(ride.radius + WHEEL_HALF_WIDTH + 20)
    }
    // Ring the Bell's striker (#1368) stands past the lift's crest, east of the wheel's road.
    expect(Math.min(...rolled.map((p) => toWheel(p, STRIKER.x, STRIKER.z)))).toBeGreaterThan(WHEEL_HALF_WIDTH + 30)
  })

  it('tips the stalls in its way while it rolls, and only those', () => {
    expect(roll.hits.length).toBeGreaterThanOrEqual(2)
    const hit = new Set(roll.hits.map((h) => h.index))
    for (const h of roll.hits) {
      expect(stallTip(h, 0)).toBe(0)
      expect(stallTip(h, roll.path.length)).toBe(1)
      expect(h.at).toBeGreaterThan(0)
    }
    // A stall left standing is never in the wheel's way.
    for (const [i, s] of layout.stalls.entries()) {
      if (hit.has(i)) continue
      for (const p of rolled) expect(toWheel(p, s.x, s.z)).toBeGreaterThan(WHEEL_HALF_WIDTH)
    }
  })
})
