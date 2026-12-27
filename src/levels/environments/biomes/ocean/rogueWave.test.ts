import { describe, expect, it } from 'vitest'
import { formationSlots } from '@/entities/spawning/spawnPlacement'
import { shippedLevels } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { indexAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import { withTunnels } from '@/track/setPieces'
import { getTrackDimensions } from '@/track/trackDimensions'
import type { RiddenLevel } from '@/types/level'
import { createRng } from '@/utils/rng'
import type { Vec3 } from '@/utils/vec3'
import {
  ROGUE_WAVE, SECTION_SAMPLES, createWaveShape, crestPeak, shapeWave, surfPoint, waveSeconds, waveVisible, wavePoint,
} from './rogueWave.hot'
import { rogueWaveSite, surfSlots, waveSurfaceAt, type RogueWaveSpec } from './rogueWave'
import { rideHeading } from '../../shared/trackClearance'

const WAVE_LEVELS = shippedLevels().filter((l): l is RiddenLevel & { mechanics: { rogueWave: RogueWaveSpec } } => !!l.mechanics?.rogueWave)
/** The sea arch the corkscrew threads, ~28 s into level 3's run: the sea is calm again by then. */
const SEA_ARCH_SECONDS = 28

it('rolls only where a level asks for it, at sea: level 3 over its camelbacks (#1375)', () => {
  expect(WAVE_LEVELS.map((l) => l.id)).toEqual(['level3'])
  for (const level of WAVE_LEVELS) expect(level.biome).toBe('ocean')
})

it("draws a line formation's seeded numbers for its surfers, so the waves after them keep their places", () => {
  const surfed = createRng(1)
  const lined = createRng(1)
  surfSlots(4, surfed)
  formationSlots('line', 4, lined, 6)
  expect(surfed()).toBe(lined())
})

describe.each(WAVE_LEVELS.map((l) => [l.id, l] as const))('the Rogue Wave on %s', (_id, level) => {
  const spec = level.mechanics.rogueWave
  const curve = createTrackCurve(level.track)
  const table = withTunnels(buildArcTable(curve), level.track.tunnels, getTrackDimensions(level.track).trackScale)
  const speeds = rideModel(level.track, table)
  const site = rogueWaveSite(table, speeds, spec)
  const profile = rideProfile(table, speeds, spec.crestSeconds + ROGUE_WAVE.breakSeconds + 2)
  const shape = createWaveShape()
  const p: Vec3 = { x: 0, y: 0, z: 0 }

  function riderAt(seconds: number) {
    const ridden = riddenBetween(profile, 0, seconds)
    const i = indexAtT(table, tAtLoopDistance(table, ridden))
    return { ridden, x: table.x[i], y: table.y[i], z: table.z[i], heading: rideHeading(table, i) }
  }

  it('runs on ride distance: rising at ~19 s, its crest under the car at the camelbacks, broken flat before the sea arch', () => {
    expect(rogueWaveSite(table, speeds, spec)).toEqual(site)
    expect(waveVisible(waveSeconds(site, riderAt(spec.crestSeconds - ROGUE_WAVE.riseSeconds - 0.2).ridden))).toBe(false)
    expect(spec.crestSeconds - ROGUE_WAVE.riseSeconds).toBeGreaterThan(18)
    expect(spec.crestSeconds - ROGUE_WAVE.riseSeconds).toBeLessThan(20)
    expect(waveSeconds(site, riderAt(spec.crestSeconds).ridden)).toBeCloseTo(0, 1)
    expect(waveVisible(waveSeconds(site, riderAt(SEA_ARCH_SECONDS).ridden))).toBe(false)
    expect(spec.crestSeconds + ROGUE_WAVE.breakSeconds).toBeLessThan(SEA_ARCH_SECONDS)
  })

  it('passes under the rails at the crest with its measured clearance, and never takes the car', () => {
    shapeWave(site, 0, shape)
    const crest = riderAt(spec.crestSeconds)
    expect(crest.y - waveSurfaceAt(site, shape, crest.x, crest.z)).toBeGreaterThanOrEqual(ROGUE_WAVE.clearance - 0.5)
    expect(shape.height).toBeGreaterThan(50)
    let worst = Infinity
    for (let t = spec.crestSeconds - ROGUE_WAVE.riseSeconds; t <= spec.crestSeconds + ROGUE_WAVE.breakSeconds; t += 0.05) {
      const r = riderAt(t)
      shapeWave(site, waveSeconds(site, r.ridden), shape)
      worst = Math.min(worst, r.y - waveSurfaceAt(site, shape, r.x, r.z))
    }
    expect(worst).toBeGreaterThan(ROGUE_WAVE.clearance - 0.5)
  })

  it('stands up ahead of the car, its face toward it, a second before the crest', () => {
    const r = riderAt(spec.crestSeconds - 1)
    shapeWave(site, waveSeconds(site, r.ridden), shape)
    const ahead = (shape.x - r.x) * r.heading.x + (shape.z - r.z) * r.heading.z
    expect(ahead).toBeGreaterThan(20)
    expect(ahead).toBeLessThan(120)
    expect(shape.height).toBeGreaterThan(0.8 * site.height)
    // The face looks back along the ride: the wave rolls at the car.
    expect(site.dirX * r.heading.x + site.dirZ * r.heading.z).toBeLessThan(-0.95)
  })

  it("towers over the rider's eye as it rolls in (#2360), then breaks open under the rails with its shoulders still up", () => {
    const { eyeHeight } = getTrackDimensions(level.track)
    const r = riderAt(spec.crestSeconds - 1.5)
    shapeWave(site, waveSeconds(site, r.ridden), shape)
    expect(shape.height * crestPeak(shape.tau, 0)).toBeGreaterThan(r.y + eyeHeight + 20)
    expect(crestPeak(0, 0)).toBe(1)
    for (const side of [-1, 1]) expect(crestPeak(0, side * ROGUE_WAVE.gap)).toBe(ROGUE_WAVE.tower)
  })

  it('keeps its surfing sharks in its face, in front of the car and under the lip', () => {
    const slots = surfSlots(4, createRng(1))
    for (const t of [spec.crestSeconds - 3, spec.crestSeconds - 1]) {
      const r = riderAt(t)
      shapeWave(site, waveSeconds(site, r.ridden), shape)
      for (const v of slots) {
        surfPoint(site, shape, v, p)
        expect((p.x - r.x) * r.heading.x + (p.z - r.z) * r.heading.z).toBeGreaterThan(10)
        const crest = shape.height * crestPeak(shape.tau, v)
        expect(p.y).toBeLessThan(crest)
        expect(p.y).toBeGreaterThan(0.25 * crest)
        // Inside: the water's top over it is above it.
        expect(waveSurfaceAt(site, shape, p.x, p.z)).toBeGreaterThan(p.y)
      }
    }
  })

  it('stays a sheet: every vertex finite, nothing below the sea', () => {
    let bad = 0
    for (let tau = -ROGUE_WAVE.riseSeconds; tau <= ROGUE_WAVE.breakSeconds; tau += 0.25) {
      shapeWave(site, tau, shape)
      for (let i = 0; i < SECTION_SAMPLES; i++) {
        for (const v of [-ROGUE_WAVE.halfSpan, 0, ROGUE_WAVE.halfSpan]) {
          wavePoint(site, shape, i, v, p)
          if (!Number.isFinite(p.x + p.y + p.z) || p.y < 0) bad++
        }
      }
    }
    expect(bad).toBe(0)
  })
})
