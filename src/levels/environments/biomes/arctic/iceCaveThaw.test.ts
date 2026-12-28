import { describe, expect, it } from 'vitest'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { biomeHeightFunction } from '@/levels/environments/biomeRegistry'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import { BREAK_OUT_SECONDS } from '@/entities/spawning/breakOut'
import { ARCTIC_TRACK } from './arcticTrack'
import { ICE_CAVE, iceCaveSpan } from './iceCaveGeometry'
import { arcticBreakOut, thawSlots } from './iceCaveThaw'
import * as THAW from './thaw'
import { CLINGERS } from './shelfBreak'

const curve = createTrackCurve(ARCTIC_TRACK)
const table = buildArcTable(curve)
const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
const groundFn = drawnTerrain('arctic', biomeHeightFunction('arctic', trackSamples), trackSamples).surface
const cave = ARCTIC_TRACK.darkSections!.find((s) => s.look === 'ice')!
const span = iceCaveSpan(table, cave)
const sections = ARCTIC_TRACK.darkSections!
const slots = thawSlots(table, sections.find((s) => s.look === 'ice')!, groundFn)
const profile = rideProfile(table, rideModel(ARCTIC_TRACK, table), RUN_SECONDS)
/** Level seconds when the rider reaches arc distance `s`. */
const secondsAt = (s: number) => {
  let t = 0
  while (riddenAt(profile, t) < s && t < RUN_SECONDS) t += 0.01
  return t
}
/** Distance from the track's centreline, in plan, at the nearest table sample. */
const offTrack = (p: { x: number; z: number }) => {
  let best = Infinity
  for (let i = 0; i < table.count; i++) best = Math.min(best, Math.hypot(table.x[i] - p.x, table.z[i] - p.z))
  return best
}

describe('the Thaw (#1382): snowmen frozen in the ice cave’s walls', () => {
  it('has one slot per member of the cave’s break-out wave', () => {
    const waves = getLevelConfig('level4')!.enemies.filter((w) => w.breakOut)
    // The cave's, then the Yeti's last cliffs' (#2512)
    expect(waves.map((w) => w.count)).toEqual([THAW.count, CLINGERS.length])
    expect(slots).toHaveLength(THAW.count)
    expect(arcticBreakOut(groundFn, table, sections)).toHaveLength(THAW.count + CLINGERS.length)
  })

  it('lays every frozen snowman inside the wall’s ice, between its shells, along the cave and clear of the track', () => {
    const out = slots.filter((slot) => {
      // The flattened shape's half depth fits the ice either side of the shells' midpoint, and its height and width stay in the vault's span.
      const depth = THAW.halfWidth * THAW.flatten
      const along = slot.s - span.fromS
      return depth > slot.thickness / 2 - 4 || along < THAW.halfWidth || slot.s > span.toS - THAW.halfWidth ||
        offTrack(slot.from) < ICE_CAVE.halfWidth / 2 || Math.abs(Math.hypot(slot.up.x, slot.up.y, slot.up.z) - 1) > 1e-6
    })
    expect(out).toEqual([])
    expect(new Set(slots.map((s) => s.wall))).toEqual(new Set([-1, 1]))
  })

  it('breaks each out ahead of the car once it is inside the cave, landing on the floor ahead of it, clear of the rails', () => {
    const bad = slots.filter((slot) => {
      const breakSeconds = secondsAt(slot.breakS)
      const landS = riddenAt(profile, breakSeconds + BREAK_OUT_SECONDS)
      const landAt = (() => {
        let best = 0
        let d = Infinity
        for (let i = 0; i < table.count; i++) {
          const e = Math.hypot(table.x[i] - slot.to.x, table.z[i] - slot.to.z)
          if (e < d) [d, best] = [e, table.s[i]]
        }
        return best
      })()
      const out = offTrack(slot.to)
      return slot.breakS >= slot.s || slot.breakS < span.fromS + 20 || landAt - landS < 120 || landAt > span.toS ||
        out < 80 || out > ICE_CAVE.halfWidth - 100
    })
    expect(bad).toEqual([])
  })

  it('breaks them out one after another through the cave', () => {
    const order = slots.map((s) => s.breakS)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
})
