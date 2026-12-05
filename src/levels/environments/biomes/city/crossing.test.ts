import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildTrackIndex } from '../../shared/trackClearance'
import { trackExtent } from '../../shared/trackScatter'
import { CITY_REACH, footprintDistance, layoutCity, streetTowers } from './cityLayout'
import {
  CROSSING,
  CROSSING_PERCH,
  MARCH_REACH,
  ROAD_HALF,
  SIGNAL,
  WALK_HALF,
  crossingOnRun,
  crossingSignal,
  knocks,
  onCrossing,
  onRoad,
  releaseTravel,
  resetCrossing,
  signalInReach,
  sinceFlip,
} from './crossing'
import { carDistance } from './traffic.hot'
import { laneRuns, layoutTraffic } from './trafficPaths'

const table = buildArcTable(createTrackCurve(shippedLevel('level7').track))
const towers = streetTowers(layoutCity(table, trackExtent(table)))
const runs = laneRuns(table, trackExtent(table) * CITY_REACH, towers)
const traffic = layoutTraffic(runs, 0)
const track = buildTrackIndex(table)

/** Held car `i`'s x (the avenue runs along x) `since` seconds after the release. */
const carX = (i: number, since: number) => traffic.start[i * 3] + traffic.dir[i * 2] * carDistance(traffic, i, 0, since)

describe("Don't Walk (#1405)", () => {
  it('stands on the avenue, clear of the rails and the towers, its signal on the kerb', () => {
    expect(track.near(CROSSING.x, CROSSING.z, 60)).toBe(false)
    expect(track.near(SIGNAL.x, SIGNAL.z, 40)).toBe(false)
    for (const t of towers) {
      expect(footprintDistance(t, CROSSING.x, CROSSING.z)).toBeGreaterThan(ROAD_HALF)
      expect(footprintDistance(t, SIGNAL.x, SIGNAL.z)).toBeGreaterThan(1)
    }
    expect(Math.abs(SIGNAL.z - CROSSING.z)).toBeGreaterThan(ROAD_HALF)
  })

  it('flips to the hand when shot, and back to WALK each run', () => {
    resetCrossing()
    expect(sinceFlip(20)).toBe(-1)
    crossingSignal.flippedAt = 15
    expect(sinceFlip(17.5)).toBe(2.5)
    resetCrossing()
    expect(sinceFlip(17.5)).toBe(-1)
  })

  it('tells a bot on the road from one on a kerb, and its spots from the street', () => {
    expect(onRoad(0)).toBe(true)
    expect(onRoad(ROAD_HALF - 1)).toBe(true)
    expect(onRoad(-ROAD_HALF - 1)).toBe(false)
    expect(onRoad(MARCH_REACH)).toBe(false)
    // The march's spots are all the crossing's, kerb to kerb
    for (const u of [-1, 0, 1]) for (const v of [-1, 1]) {
      const a = u * CROSSING_PERCH.halfLength
      const b = v * CROSSING_PERCH.halfWidth
      const c = Math.cos(CROSSING_PERCH.yaw)
      const s = Math.sin(CROSSING_PERCH.yaw)
      expect(onCrossing(CROSSING.x + a * c + b * s, CROSSING.z - a * s + b * c)).toBe(true)
    }
    expect(onCrossing(CROSSING.x + 40, CROSSING.z)).toBe(false)
  })

  it('holds both lanes of the avenue at the red, short of the crosswalk, and nothing else', () => {
    const crossing = runs.filter((r) => crossingOnRun(r) >= 0)
    expect(crossing.map((r) => r.dx).sort()).toEqual([-1, 1])
    expect(traffic.held).toBeGreaterThanOrEqual(4)
    for (let i = 0; i < traffic.held; i++) {
      const x = carX(i, -1)
      // Waiting on the near side of the stripes for its way, and the same until the light changes
      expect((CROSSING.x - x) * traffic.dir[i * 2]).toBeGreaterThan(WALK_HALF)
      expect(carX(i, 0)).toBe(x)
    }
  })

  it('releases them through the crossing: they pull away, then run at their speed', () => {
    expect(releaseTravel(-1, 100)).toBe(0)
    expect(releaseTravel(0.5, 100)).toBeLessThan(50)
    expect(releaseTravel(3, 100) - releaseTravel(2, 100)).toBeCloseTo(100)
    for (let i = 0; i < traffic.held; i++) {
      // Past the far side of the stripes within four seconds of the release (`KNOCK_SECONDS` in DontWalk.tsx)
      expect((carX(i, 4) - CROSSING.x) * traffic.dir[i * 2]).toBeGreaterThan(WALK_HALF)
    }
  })

  it('knocks over a bot on the road in its lane, not one on a kerb', () => {
    const lane = CROSSING.z + 11
    expect(knocks(CROSSING.x, lane, CROSSING.x + 4, CROSSING.z)).toBe(true)
    expect(knocks(CROSSING.x, lane, CROSSING.x + 4, CROSSING.z + ROAD_HALF + 20)).toBe(false)
    expect(knocks(CROSSING.x - 40, lane, CROSSING.x, CROSSING.z)).toBe(false)
    // Just off the road, inside the car's reach across its lane: on the kerb all the same
    expect(knocks(CROSSING.x, lane, CROSSING.x, CROSSING.z + ROAD_HALF + 1)).toBe(false)
    // A kerb bot stepped east into its waiting row, or anything low over the avenue off the stripes
    expect(knocks(CROSSING.x + 30, lane, CROSSING.x + 30, CROSSING.z)).toBe(false)
  })

  it('can be shot from the launch straight, looking down the avenue at it, and from nowhere else', () => {
    const curve = createTrackCurve(shippedLevel('level7').track)
    let first: { x: number; z: number } | null = null
    const elsewhere: string[] = []
    for (let i = 0; i <= 400; i++) {
      const p = curve.getPointAt(i / 400)
      const reach = signalInReach(p.x, p.y, p.z, 0)
      if (reach && !first) first = { x: p.x, z: p.z }
      // After the corner the rider climbs away north: the crossing is behind the shoulder
      if (reach && p.z < 580) elsewhere.push(`${p.x.toFixed(0)},${p.z.toFixed(0)}`)
    }
    // In reach from the straight (x from -520 or so, the station's end of it a speck 900 away), on the station's avenue
    expect(first!.z).toBeGreaterThan(590)
    expect(first!.x).toBeGreaterThan(-700)
    expect(first!.x).toBeLessThan(-240)
    expect(elsewhere).toEqual([])
    const start = curve.getPointAt(0)
    expect(signalInReach(start.x, start.y, start.z, 0)).toBe(false)
  })
})
