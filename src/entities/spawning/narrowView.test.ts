import { describe, expect, it } from 'vitest'
import { horizontalFov } from '@/track/cameraFov.hot'
import { shippedLevels } from '@/levels/shippedLevels'
import { biomeHeightFunction, BIOMES } from '@/levels/environments/biomeRegistry'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { hardRouteFor } from '@/track/mechanics'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { getTrackDimensions } from '@/track/trackDimensions'
import { sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { createRng } from '@/utils/rng'
import type { EnemyType, EnemyWave, RiddenLevel } from '@/types/level'
import { maxReadableDistance } from '../enemies/enemyReadability'
import { ENEMY_PLACEMENT } from './enemyPlacement'
import { NARROW_BELOW, bestOf, narrowView, stretchCost, type NarrowView, type OnScreen } from './narrowView'
import { ENTRY_SECONDS, rideAheadOfWaves } from './rideAhead'
import { NEAR_FIELD } from './placementBounds'
import { formationSlots, type ChoreographedFormation } from './formations'
import { indexAhead, riderFrame, trackPoint, type RiderFrame } from './riderView'
import { placeFormationWave } from './formationWave'
import { placeTracksideWave } from './tracksideWave'
import { tracksideSlots } from './tracksideSlots'
import type { EnemyOut } from './waveSight'
import type { Vec3 } from '@/utils/vec3'

const UPRIGHT = 390 / 844
const SHOT_EVERY_S = 1 / 3

function inUprightPicture(look: RiderFrame, p: Vec3, reach: number): boolean {
  const d = { x: p.x - look.eye.x, y: p.y - look.eye.y, z: p.z - look.eye.z }
  const along = (v: Vec3) => d.x * v.x + d.y * v.y + d.z * v.z
  const depth = along(look.dir)
  const { tanAcross, tanUp } = narrowView(UPRIGHT)!
  return depth > 0 && Math.hypot(d.x, d.y, d.z) < reach && Math.abs(along(look.right)) < tanAcross * depth && Math.abs(along(look.up)) < tanUp * depth
}

function world(level: RiddenLevel) {
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
  const groundFn = drawnTerrain(level.biome, biomeHeightFunction(level.biome, trackSamples), trackSamples).surface
  const { trackScale } = getTrackDimensions(level.track)
  const hardTable = hardRouteFor(curve, level.track.mechanics)?.table
  const rides = rideAheadOfWaves(table, rideModel(level.track, table), level.enemies, level.boss?.at, trackScale)
  const { bounds } = BIOMES[level.biome]
  const keepOff = BIOMES[level.biome].keepOff?.(groundFn, table) ?? []
  const profile = rideProfile(table, rideModel(level.track, table), RUN_SECONDS)
  /** Where the rider is as the wave activates. */
  const startOf = (wave: EnemyWave) => indexAhead(table, 0, riddenAt(profile, wave.spawnDelay ?? 0))
  /** Where the wave's members land, from the same seeded slots whatever the view; null for a wave neither in formation nor trackside. */
  const place = (wave: EnemyWave, narrow?: NarrowView, out: readonly EnemyOut[] = []): Vec3[] | null => {
    const riderIndex = startOf(wave)
    const at = { table: wave.route ? hardTable! : table, riderIndex, camera: trackPoint(table, riderIndex), type: wave.type, groundFn, ride: rides[level.enemies.indexOf(wave)], bounds, narrow, out }
    const { surface, scatter } = ENEMY_PLACEMENT[wave.type]
    if (wave.formation && wave.formation !== 'scatter') {
      const formation: ChoreographedFormation = wave.formation
      const slots = formationSlots(formation, wave.count, createRng(1337), wave.formationSpread)
      return placeFormationWave({ ...at, formation, origin: wave.formationOrigin, slots }).map((p) => p.position)
    }
    return scatter === 'trackside' ? placeTracksideWave({ ...at, keepOff, slots: tracksideSlots(wave.count, surface, createRng(1337), wave.formationSpread) }) : null
  }
  /** Whether an upright phone has `p` in its picture `t` seconds into the run. */
  const inPictureAt = (t: number, type: EnemyType, p: Vec3) =>
    inUprightPicture(riderFrame(table, indexAhead(table, 0, riddenAt(profile, t)), trackScale), p, maxReadableDistance(type))
  return { level, bounds, startOf, table, place, inPictureAt }
}

describe('narrowView', () => {
  it('is none for a wide screen, 960x540 and a turned phone included, or a bad size', () => {
    for (const aspect of [960 / 540, 844 / 390, NARROW_BELOW, 0, NaN]) expect(narrowView(aspect)).toBeUndefined()
  })

  it('draws an upright phone\'s waves in to no less than what it sees of a wide view, the wave as laid out tried first', () => {
    const { squeezes, tanAcross } = narrowView(UPRIGHT)!
    expect(squeezes[0]).toBe(1)
    expect(Math.min(...squeezes.map(Math.abs))).toBeCloseTo(0.37, 2)
    expect(tanAcross).toBeLessThan(Math.tan((horizontalFov(100, UPRIGHT) * Math.PI) / 360))
  })
})

describe('the pick', () => {
  const ahead: OnScreen = { across: 0, up: 0 }
  const aside: OnScreen = { across: 0.4, up: 0 }
  const seenIn = (from: number, to: number, at = ahead) => Array.from({ length: 12 }, (_, i) => (i >= from && i < to ? at : null))

  it('fills an empty stretch before it crowds a full one', () => {
    const early = seenIn(0, 6)
    expect(stretchCost([early, seenIn(6, 12)], 1)).toBeLessThan(stretchCost([early, early], 1))
  })

  it('counts a target as gone once there was time to shoot it', () => {
    expect(stretchCost([seenIn(0, 12)], 1)).toBeGreaterThan(stretchCost([seenIn(8, 12)], 1))
  })

  it('spreads targets out rather than stack them in one aim circle', () => {
    const stacked = Array.from({ length: 6 }, () => seenIn(0, 12))
    expect(stretchCost([...stacked.slice(3), ...stacked.slice(3).map(() => seenIn(0, 12, aside))], 1)).toBeLessThan(stretchCost(stacked, 1))
  })

  it('keeps the first of equals: the wave as laid out', () => {
    expect(bestOf([2, 2, 2])).toBe(0)
    expect(bestOf([1, 3, 3])).toBe(1)
  })
})

describe.each(shippedLevels().map((l) => [l.id, world(l)] as const))('%s on an upright phone', (_id, { level, bounds, startOf, table, place, inPictureAt }) => {
  const waves = level.enemies.filter((w) => !w.route && !w.releasedBy && place(w))

  it('a wide screen places every wave as with no view at all', () => {
    for (const wave of level.enemies) expect(place(wave, narrowView(960 / 540), [{ position: { x: 0, y: 0, z: 0 }, type: wave.type }])).toEqual(place(wave))
  })

  it.skipIf(!!bounds)('a rider shooting what is in the picture has nothing to shoot for less of the run, and nothing lands in the near field', () => {
    const emptySteps = (narrow?: NarrowView) => {
      const live: (EnemyOut & { from: number })[] = []
      const due = [...waves].sort((a, b) => (a.spawnDelay ?? 0) - (b.spawnDelay ?? 0))
      let empty = 0
      for (let t = 0; t < level.boss!.at; t += SHOT_EVERY_S) {
        while (due.length && (due[0].spawnDelay ?? 0) <= t) {
          const wave = due.shift()!
          const eye = trackPoint(table, startOf(wave))
          live.push(...place(wave, narrow, live)!.map((position) => {
            expect(Math.hypot(position.x - eye.x, position.y - eye.y, position.z - eye.z)).toBeGreaterThanOrEqual(NEAR_FIELD - 1e-6)
            return { position, type: wave.type, from: (wave.spawnDelay ?? 0) + ENTRY_SECONDS }
          }))
        }
        const target = live.findIndex((e) => t >= e.from && inPictureAt(t, e.type, e.position))
        if (target < 0) empty++
        else live.splice(target, 1)
      }
      return empty
    }
    // The steps before the first wave has flown in are empty in any view.
    const fewest = Math.ceil(ENTRY_SECONDS / SHOT_EVERY_S)
    expect(emptySteps(narrowView(UPRIGHT))).toBeLessThan(Math.max(emptySteps(), fewest + 1))
  })
})
