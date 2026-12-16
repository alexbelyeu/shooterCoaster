import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { createTrackCurve } from './curves/createTrackCurve'
import { buildArcTable } from './arcLength'
import { distanceAtT } from './arcLength.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { curveTangentY, lapSeconds, rideProfile, rideSpeeds, type TangentY } from './ridePhysics'
import { advanceRide, nextVelocity, rideStartingAt, riddenAt, riddenBetween, secondsAtRidden } from './ridePhysics.hot'

describe('nextVelocity', () => {
  const speeds = { roll: 0.001, min: 0.01, max: 0.05 }

  it('speeds up downhill, slows uphill, within the ride speeds', () => {
    expect(nextVelocity(0.02, -0.5, 1, speeds)).toBeCloseTo(0.0205)
    expect(nextVelocity(0.02, 0.5, 1, speeds)).toBeCloseTo(0.0195)
    expect(nextVelocity(0, 0, 1, speeds)).toBe(speeds.min)
    expect(nextVelocity(0.05, -1, 3, speeds)).toBe(speeds.max)
  })
})

// Today's rule; the v2 ride's profile is rideV2.test.ts's.
describe.each(shippedLevels().flatMap((l) => (l.track.ride === 'v2' ? [] : [[l.id, l.track] as const])))('%s rideProfile', (_id, track) => {
  const table = buildArcTable(createTrackCurve(track))
  const speeds = rideSpeeds(track)
  const profile = rideProfile(table, speeds, RUN_SECONDS)

  it('rides forward every tenth of a second', () => {
    for (let k = 2; k < profile.length; k++) expect(profile[k]).toBeGreaterThan(profile[k - 1])
  })

  it('is the arc the coaster rides, not track fraction × length (the curve parameter is not arc length)', () => {
    const curve = createTrackCurve(track)
    const state = { progress: 0, velocity: 0, time: 0 }
    let arc = 0
    for (let k = 1; k <= 10 * 10; k++) {
      for (let f = 0; f < 6; f++) {
        const from = distanceAtT(table, state.progress)
        advanceRide(state, curveTangentY(curve), speeds, 1)
        arc += (distanceAtT(table, state.progress) - from + table.length) % table.length
      }
      if (k % 10 === 0) expect(Math.abs(profile[k] - arc)).toBeLessThan(0.02 * arc + 1)
    }
  })

  it('measures the arc between two level times, clamped to the run', () => {
    const half = RUN_SECONDS / 2
    expect(riddenBetween(profile, 0, RUN_SECONDS)).toBeCloseTo(riddenBetween(profile, 0, half) + riddenBetween(profile, half, RUN_SECONDS))
    expect(riddenBetween(profile, half, half)).toBe(0)
    expect(riddenBetween(profile, half, 0)).toBe(0)
    expect(riddenBetween(profile, RUN_SECONDS, RUN_SECONDS + 10)).toBe(0)
  })

  it('turns a distance ridden back into the level time it was reached, clamped to the run', () => {
    for (const seconds of [3.25, 17.5, RUN_SECONDS / 2, RUN_SECONDS - 0.05]) {
      expect(secondsAtRidden(profile, riddenAt(profile, seconds))).toBeCloseTo(seconds, 3)
    }
    expect(secondsAtRidden(profile, -5)).toBe(0)
    expect(secondsAtRidden(profile, profile[profile.length - 1] + 100)).toBeCloseTo(RUN_SECONDS, 5)
  })
})

const flat: TangentY = () => 0

describe('advanceRide', () => {
  const speeds = rideSpeeds({ rollerSpeed: 0.00001, minRollerSpeed: 0.0001 })

  it('a standing car picks up the minimum speed, holds it on the flat and wraps past 1', () => {
    const state = advanceRide({ progress: 0.9999, velocity: 0, time: 0 }, flat, speeds, 1)
    expect(state).toEqual({ progress: 0.9999, velocity: speeds.min, time: 1 / 60 })
    advanceRide(state, flat, speeds, 3)
    expect(state.progress).toBeCloseTo(0.9999 + 3 * speeds.min - 1, 10)
  })

  it('rides a long step in steps of at most 3 frames, and caps the speed downhill', () => {
    const downhill: TangentY = () => -1
    const state = advanceRide({ progress: 0, velocity: speeds.min, time: 0 }, downhill, speeds, 1e6)
    expect(state.velocity).toBe(speeds.max)
    expect(speeds.max / speeds.min).toBe(5)
  })

  it('picks a run up where the ride from GO would be that many seconds in (a Boss Rush stage)', () => {
    const ridden = { progress: 0, velocity: 0, time: 0 }
    for (let step = 0; step < 40; step++) advanceRide(ridden, flat, speeds, 3)
    const picked = rideStartingAt({ progress: 0.5, velocity: 1, time: 9 }, flat, speeds, 2)
    expect(picked.progress).toBeCloseTo(ridden.progress, 12)
    expect(picked.velocity).toBe(ridden.velocity)
    expect(picked.time).toBeCloseTo(2, 12)
    expect(rideStartingAt({ progress: 0.5, velocity: 1, time: 9 }, flat, speeds, 0)).toEqual({ progress: 0, velocity: 0, time: 0 })
  })
})

/** Pinned (#452): a 60 s lap would ride 2.2–3.8× faster than today, a different ride, so a run rides 0.25–0.6 of a lap. */
const LAPS: Record<string, number> = { level1: 147, level2: 165, level3: 99, level4: 193 }

describe.each(shippedLevels().flatMap((l) => (l.track.ride === 'v2' ? [] : [[l.id, l.track] as const])))('the ride on %s', (id, track) => {
  it('laps in its pinned time, longer than a run', () => {
    const curve = createTrackCurve(track)
    const lap = lapSeconds(curve, rideSpeeds(track))
    expect(lap).toBeGreaterThan(RUN_SECONDS)
    expect(Math.abs(lap - LAPS[id])).toBeLessThan(1)
  })
})
