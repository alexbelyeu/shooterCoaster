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
  kerbDx,
  kerbDz,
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

/** Held car `i`'s z (the street runs along z) `since` seconds after the release. */
const carZ = (i: number, since: number) => traffic.start[i * 3 + 2] + traffic.dir[i * 2 + 1] * carDistance(traffic, i, 0, since)

describe("Don't Walk (#1405)", () => {
  it('stands on the street past the corner, clear of the rails and the towers, its signal and its kerb bots too', () => {
    expect(track.near(CROSSING.x, CROSSING.z, 60)).toBe(false)
    expect(track.near(SIGNAL.x, SIGNAL.z, 40)).toBe(false)
    for (const t of towers) {
      expect(footprintDistance(t, CROSSING.x, CROSSING.z)).toBeGreaterThan(ROAD_HALF)
      expect(footprintDistance(t, SIGNAL.x, SIGNAL.z)).toBeGreaterThan(1)
      // The march's ends and every place in the waiting rows stand off every tower's footprint
      for (const side of [-1, 1]) for (let slot = 0; slot <= 6; slot++) {
        expect(footprintDistance(t, CROSSING.x + side * MARCH_REACH + kerbDx(slot, side), CROSSING.z + kerbDz(slot))).toBeGreaterThan(0)
      }
    }
    expect(SIGNAL.z - CROSSING.z).toBeGreaterThan(WALK_HALF)
    expect(Math.abs(SIGNAL.x - CROSSING.x)).toBeGreaterThan(ROAD_HALF)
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
    expect(onCrossing(CROSSING.x, CROSSING.z + 20)).toBe(false)
    expect(onCrossing(CROSSING.x + MARCH_REACH + 1, CROSSING.z)).toBe(false)
  })

  it('holds both lanes of the street at the red, short of the crosswalk, and nothing else', () => {
    const crossing = runs.filter((r) => crossingOnRun(r) >= 0)
    expect(crossing.map((r) => r.dz).sort()).toEqual([-1, 1])
    expect(traffic.held).toBeGreaterThanOrEqual(4)
    for (let i = 0; i < traffic.held; i++) {
      const z = carZ(i, -1)
      // Waiting on the near side of the stripes for its way, and the same until the light changes
      expect((CROSSING.z - z) * traffic.dir[i * 2 + 1]).toBeGreaterThan(WALK_HALF)
      expect(carZ(i, 0)).toBe(z)
    }
  })

  it('releases them through the crossing: they pull away, then run at their speed', () => {
    expect(releaseTravel(-1, 100)).toBe(0)
    expect(releaseTravel(0.2, 100)).toBeLessThan(20)
    expect(releaseTravel(3, 100) - releaseTravel(2, 100)).toBeCloseTo(100)
    for (let i = 0; i < traffic.held; i++) {
      // The first of each lane on the stripes within a second, while the rider still looks at them; all of them past
      // the far side within four (`KNOCK_SECONDS` in DontWalk.tsx)
      expect((carZ(i, 4) - CROSSING.z) * traffic.dir[i * 2 + 1]).toBeGreaterThan(WALK_HALF)
    }
    const firsts = [0, 1, 2, 3, 4, 5].filter((i) => i < traffic.held).map((i) => Math.abs(carZ(i, 0.8) - CROSSING.z))
    expect(firsts.filter((d) => d < WALK_HALF + 14).length).toBeGreaterThanOrEqual(2)
  })

  it('knocks over a bot on the road in its lane, not one on a kerb', () => {
    const lane = CROSSING.x + 11
    expect(knocks(lane, CROSSING.z, CROSSING.x, CROSSING.z + 4)).toBe(true)
    expect(knocks(lane, CROSSING.z, CROSSING.x + ROAD_HALF + 20, CROSSING.z + 4)).toBe(false)
    expect(knocks(lane, CROSSING.z - 40, CROSSING.x, CROSSING.z)).toBe(false)
    // Just off the road, inside the car's reach across its lane: on the kerb all the same
    expect(knocks(lane, CROSSING.z, CROSSING.x + ROAD_HALF + 1, CROSSING.z)).toBe(false)
    // A kerb bot stepped out into its waiting row, or anything low over the street off the stripes
    expect(knocks(lane, CROSSING.z, CROSSING.x + MARCH_REACH + kerbDx(3, 1), CROSSING.z)).toBe(false)
    expect(knocks(lane, CROSSING.z + 30, lane, CROSSING.z + 30)).toBe(false)
  })

  it('can be shot only on the straight down the street, looking at it', () => {
    const curve = createTrackCurve(shippedLevel('level7').track)
    const near = (u: number) => {
      const p = curve.getPointAt(u)
      return signalInReach(p.x, p.y, p.z, 0)
    }
    // The drop and the run down the avenue to the corner: the crossing hides behind the towers
    expect(near(0.26)).toBe(false)
    expect(near(0.3)).toBe(false)
    expect(near(0.32)).toBe(false)
    // The straight down x = 600 to it
    expect(near(0.34)).toBe(true)
    expect(near(0.36)).toBe(true)
  })
})
