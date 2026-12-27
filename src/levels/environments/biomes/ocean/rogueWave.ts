/** Ocean's Rogue Wave (#1375): where it plays from the level's `mechanics.rogueWave`, on ride distance like the whale's breach. */
import type { ArcTable } from '@/track/arcLength'
import { indexAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { riddenBetween } from '@/track/ridePhysics.hot'
import type { Rng } from '@/utils/rng'
import type { SurfSpec } from '@/entities/spawning/surfSpec'
import { MARK_STEP, ROGUE_WAVE, createWaveShape, crestBow, crestPeak, crestTaper, rogueWaveNow, shapeWave, surfPoint, waveSeconds, type RogueWaveSite, type WaveShape } from './rogueWave.hot'
import { rideHeading } from '../../shared/trackClearance'

/** Ocean's Rogue Wave (#1375): one swell that rolls at the ride, towers over it and breaks open under its crest; its shape is `ROGUE_WAVE` in `rogueWave.hot.ts`. */
export interface RogueWaveSpec {
  /** Level seconds at the ride's own pace when the car tops the crest the wave passes under (it runs on ride distance, like the whale). */
  crestSeconds: number
}

export function rogueWaveSite(table: ArcTable, speeds: RideSpeeds, spec: RogueWaveSpec): RogueWaveSite {
  const start = spec.crestSeconds - ROGUE_WAVE.riseSeconds
  const end = spec.crestSeconds + ROGUE_WAVE.breakSeconds
  const profile = rideProfile(table, speeds, end)
  const marks = new Float64Array(Math.round((end - start) / MARK_STEP) + 1)
  for (let k = 0; k < marks.length; k++) marks[k] = riddenBetween(profile, 0, start + k * MARK_STEP)
  const i = indexAtT(table, tAtLoopDistance(table, riddenBetween(profile, 0, spec.crestSeconds)))
  const heading = rideHeading(table, i)
  return {
    x: table.x[i], z: table.z[i], dirX: -heading.x, dirZ: -heading.z,
    height: table.y[i] - ROGUE_WAVE.clearance, crestSeconds: spec.crestSeconds, marks,
  }
}

/** The water's top at world (x, z): the highest the section reaches there (the lip overhangs the face). */
export function waveSurfaceAt(site: RogueWaveSite, shape: WaveShape, x: number, z: number): number {
  const dx = x - shape.x
  const dz = z - shape.z
  const v = -dx * site.dirZ + dz * site.dirX
  const s = dx * site.dirX + dz * site.dirZ - crestBow(v)
  let top = 0
  for (let i = 1; i < shape.s.length; i++) {
    const a = shape.s[i - 1]
    const b = shape.s[i]
    if ((s - a) * (s - b) > 0) continue
    const f = a === b ? 0 : (s - a) / (b - a)
    top = Math.max(top, shape.y[i - 1] + (shape.y[i] - shape.y[i - 1]) * f)
  }
  return top * crestTaper(v) * crestPeak(shape.tau, v)
}

/**
 * A surfing line's sharks along the crest, `spacing` apart about its middle, each a little off its mark. Each takes three
 * draws, a formation slot's (`formationSlots`), so the waves after it keep the seeded places they had behind the shoal it
 * replaced: two fewer draws moved every later line's jitter and put four in one aim circle at 25–32 s (`pacing (level3)`).
 */
export const SURF_SPACING = 130
const SURF_DRAWS = 3
export function surfSlots(count: number, rng: Rng): number[] {
  return Array.from({ length: count }, (_, i) => {
    const jitter = rng() - 0.5
    for (let d = 1; d < SURF_DRAWS; d++) rng()
    return (i - (count - 1) / 2) * SURF_SPACING + jitter * 40
  })
}

/** The ocean's surf for the spawner (`BiomeDefinition.surf`): a `surf` wave's marks, and where each stands in the wave's face as it spawns. */
export const OCEAN_SURF: SurfSpec = {
  slots: surfSlots,
  pointAt: (slot, ridden, out) => {
    const site = rogueWaveNow.site
    if (!site) throw new Error("a surf wave needs the level's Rogue Wave")
    return surfPoint(site, shapeWave(site, waveSeconds(site, ridden), createWaveShape()), slot, out)
  },
}
