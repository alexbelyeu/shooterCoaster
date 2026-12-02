import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { BEAT_TOLERANCE_SECONDS } from '@/track/rideV2'
import { eyeClearance } from '@/track/elements/headChopper'
import { getTrackDimensions } from '@/track/trackDimensions'
import { shippedLevel } from '@/levels/shippedLevels'
import type { TrackParams } from '@/types/level'
import { buildParkRide, PARK_TRACK } from './parkTrack'
import { RIDES } from './parkSpec'

/** The small Ferris wheel as drawn (`FerrisWheel.tsx`): its rim and the gondolas hanging off it, 8 units deep, on flat ground. */
const wheel = RIDES.find((r) => r.kind === 'ferrisWheel' && r.radius === 60)!
const wheelBox = {
  min: { x: wheel.x - wheel.radius - 4, y: 0, z: wheel.z - 6 },
  max: { x: wheel.x + wheel.radius + 4, y: 2 * wheel.radius + 14, z: wheel.z + 6 },
}

// The authored ride and the one the game ships (`parkLevel.ts`, rounded to whole units by `scripts/gen-ride-levels.mjs`):
// a regeneration that rounds the drop under 60° or the near miss out of its band fails here.
describe.each([
  ['as shipped', shippedLevel('level1').track],
  ['as authored', PARK_TRACK],
] as [string, TrackParams][])("level 1's ride (#863), %s", (_name, track) => {
  const curve = createTrackCurve(track)
  const table = buildArcTable(curve)
  const plan = rideModel(track, table).plan!
  const eye = getTrackDimensions(track).eyeHeight

  it('lands every storyboard beat on its second', () => {
    expect(plan.landed.length).toBe(track.ride === 'v2' ? track.rideV2?.beats?.length : -1)
    const want = track.ride === 'v2' ? track.rideV2!.beats!.map((b) => b.second) : []
    plan.landed.forEach((s, i) => expect(Math.abs(s - want[i])).toBeLessThanOrEqual(BEAT_TOLERANCE_SECONDS))
  })

  it('has the kit\'s elements: a station, two lift hills, airtime, the near miss and the tow', () => {
    const kinds = buildParkRide().markers.map((m) => m.kind)
    for (const k of ['station', 'liftHill', 'airtimeHill', 'slowMotion', 'headChopper', 'tow'] as const) expect(kinds).toContain(k)
    expect(kinds.filter((k) => k === 'liftHill')).toHaveLength(2)
  })

  it('carries the car off the rails on the tow (#1370): slow, steady, high over the park', () => {
    const tow = track.mechanics?.find((m) => m.kind === 'tow')
    if (tow?.kind !== 'tow') throw new Error('no tow')
    const from = tow.from * table.length
    const to = tow.to * table.length
    const speeds: number[] = []
    for (let k = 0; k < plan.distance.length && plan.distance[k] <= to; k++) if (plan.distance[k] >= from) speeds.push(plan.speed[k])
    // About ten seconds, carried at its speed (the plan's warp eases it up from the turn's slower stretch).
    expect(speeds.length / 60).toBeGreaterThan(9)
    expect(Math.min(...speeds)).toBeGreaterThan(0.7 * tow.speed)
    expect(Math.max(...speeds)).toBeLessThan(1.15 * tow.speed)
    let lowest = Infinity
    for (let i = 0; i < table.count; i++) if (table.s[i] >= from && table.s[i] <= to) lowest = Math.min(lowest, table.y[i])
    expect(lowest).toBeGreaterThan(3 * eye)
  })

  it('drops at least 60° off the first lift', () => {
    let steepest = 0
    for (let i = 1; i < table.count && table.s[i] < table.length / 3; i++) {
      const ds = table.s[i] - table.s[i - 1]
      if (ds > 0) steepest = Math.max(steepest, Math.asin(Math.min(1, (table.y[i - 1] - table.y[i]) / ds)))
    }
    expect((steepest * 180) / Math.PI).toBeGreaterThanOrEqual(60)
  })

  it('passes the small Ferris wheel close, but clear: the near miss', () => {
    const near = eyeClearance(curve, wheelBox, eye)
    expect(near).toBeGreaterThan(10)
    expect(near).toBeLessThan(4 * eye)
  })
})
