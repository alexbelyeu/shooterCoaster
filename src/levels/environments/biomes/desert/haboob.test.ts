import { describe, expect, it } from 'vitest'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { shippedLevel } from '@/levels/shippedLevels'
import { levelWeather } from '../../shared/weatherPulse'
import { duskBlend, INSIDE_AT, insideEnvelope, sunVeil, wallDistance, wallHeight, wallOpacity } from './haboob'
import { RIDE_FRAME } from './landmarks'

const level = shippedLevel('level2')
/** The run, past its brake run home (57 s). */
const run = 60

/** The game seconds the car enters and leaves the Pyramid's dark passage, from the ride's own profile. */
function passageSeconds(): [number, number] {
  const table = buildArcTable(createTrackCurve(level.track))
  const profile = rideProfile(table, rideModel(level.track, table), run)
  const dark = level.track.darkSections![0]
  const second = (t: number) => profile.findIndex((d) => d >= t * table.length) / 10
  return [second(dark.from), second(dark.to)]
}

describe("level 2's haboob (#1363)", () => {
  const [enter, exit] = passageSeconds()

  it('stands on the horizon beyond the Pyramid at GO and rolls in, building, to swallow it with the rider inside', () => {
    expect(wallDistance(0)).toBeGreaterThan(3 * RIDE_FRAME.pyramidX)
    for (let t = 1; t <= INSIDE_AT; t++) {
      expect(wallDistance(t)).toBeLessThan(wallDistance(t - 1))
      expect(wallHeight(t)).toBeGreaterThanOrEqual(wallHeight(t - 1))
    }
    expect(wallDistance(INSIDE_AT)).toBeCloseTo(RIDE_FRAME.pyramidX)
    expect(INSIDE_AT).toBeGreaterThan(enter)
    expect(INSIDE_AT).toBeLessThan(exit)
  })

  it('is drawn until the rider is in the passage and gone before the car comes out of the east door', () => {
    for (let t = 0; t <= enter; t += 0.5) expect(wallOpacity(t)).toBe(1)
    expect(wallOpacity(exit)).toBe(0)
  })

  it("starts with the sandstorm's wave and holds the storm round the car as it comes out, clear by ~22 s", () => {
    expect(INSIDE_AT).toBe(levelWeather(level.enemies)!.wave.spawnDelay)
    expect(insideEnvelope(INSIDE_AT)).toBe(0)
    expect(insideEnvelope(exit)).toBe(1)
    expect(insideEnvelope(22)).toBe(0)
  })

  it('leaves the dusk for the rest of the run, blended in while the storm is thick, and none of it at GO', () => {
    expect(duskBlend(0)).toBe(0)
    expect(duskBlend(INSIDE_AT)).toBe(0)
    let lastClear = 0
    for (let t = 0; t <= run; t += 0.1) {
      if (duskBlend(t) === 0) lastClear = t
      if (duskBlend(t) > 0 && duskBlend(t) < 1) expect(insideEnvelope(t)).toBeGreaterThan(0.5)
    }
    expect(lastClear).toBeLessThan(20)
    for (let t = 22; t <= run + 30; t++) expect(duskBlend(t)).toBe(1)
  })

  it("hides the sun's flare behind the wall and inside the storm, half of it in the dusk", () => {
    expect(sunVeil(0)).toBe(1)
    expect(sunVeil(INSIDE_AT + 3)).toBe(1)
    expect(sunVeil(40)).toBe(0.5)
  })
})
