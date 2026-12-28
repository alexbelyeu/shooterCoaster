import { describe, expect, it } from 'vitest'
import { shippedLevels } from '@/levels/shippedLevels'
import { wakeCount } from '@/levels/scoring'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { createRng, hashString } from '@/utils/rng'
import { BIOMES, biomeHeightFunction } from '@/levels/environments/biomeRegistry'
import { COLOR_RAMP as DESERT_RAMP } from '@/levels/environments/biomes/desert/config'
import { buildTrackIndex } from '@/levels/environments/shared/trackClearance'
import { MIN_DELTA_E, bestContrast } from '../enemies/colourVision'
import { WAKE_DUST_COLOR, WAKE_HOLE_COLOR } from '../enemies/desertEnemyAssets'
import { clearOfKeepOff } from './placementBounds'
import { placeTracksideWave } from './tracksideWave'
import { rideAheadOfWaves } from './rideAhead'
import { trackPoint } from './riderView'
import { tracksideSlots } from './tracksideSlots'
import { SAND_WAKE, planWake, type SandWake } from './sandWake'
import { surfaced, unearths, wakeDistance, wakePoint, wakeScale, wakeSetsOff } from './sandWake.hot'

const level = shippedLevels().find((l) => l.id === 'level2')!
const curve = createTrackCurve(level.track)
const table = buildArcTable(curve)
const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
const heightFn = biomeHeightFunction(level.biome, trackSamples)
const groundFn = drawnTerrain(level.biome, heightFn, trackSamples).surface
const keepOff = BIOMES[level.biome].keepOff?.(groundFn, table) ?? []
const index = buildTrackIndex(table)
const rides = rideAheadOfWaves(table, rideModel(level.track, table), level.enemies, level.boss?.at, getTrackDimensions(level.track).trackScale)
const wakeWaves = level.enemies.filter((w) => wakeCount(w) > 0)

/** Each wake wave's wakes as the spawner plans them, for riders across the lap. */
function plannedWakes(): { wakes: SandWake[]; tried: number } {
  const wakes: SandWake[] = []
  let tried = 0
  for (const wave of wakeWaves) {
    const ride = rides[level.enemies.indexOf(wave)]
    for (const fraction of [0, 0.1, 0.2, 0.3, 0.5, 0.7]) {
      const riderIndex = Math.round(fraction * (table.count - 1))
      const camera = trackPoint(table, riderIndex)
      const slots = tracksideSlots(wave.count, 'ground', createRng(1337), wave.formationSpread)
      const placed = placeTracksideWave({ table, riderIndex, camera, type: wave.type, groundFn, slots, ride, keepOff })
      for (let i = 0; i < wakeCount(wave); i++) {
        tried++
        const wake = planWake(placed[i], camera, { index, keepOff, groundFn }, createRng(hashString(`wake:${fraction}:${i}`)))
        if (wake) {
          expect([wake.toX, wake.toZ]).toEqual([placed[i].x, placed[i].z])
          // In from beyond its slot as the rider sees it, never from the rider's side.
          expect(Math.hypot(wake.fromX - camera.x, wake.fromZ - camera.z)).toBeGreaterThan(Math.hypot(wake.toX - camera.x, wake.toZ - camera.z))
          wakes.push(wake)
        }
      }
    }
  }
  return { wakes, tried }
}

describe('sand wakes (#1361)', () => {
  const { wakes, tried } = plannedWakes()

  it('level 2 sends wakes at the station and before the door', () => {
    expect(wakeWaves.map((w) => [w.waveLabel, wakeCount(w)])).toEqual([['Incoming!', 4], ['Out of the Sand!', 3]])
  })

  it('finds a clear path for nearly every wake (a slot under the rails high overhead walks from the start)', () => {
    expect(wakes.length / tried).toBeGreaterThan(0.85)
  })

  it('keeps every point of a furrow, its surfacing slot too, clear of the rails and outside the landmarks its slot is outside', () => {
    let worstRail = Infinity
    let inLandmark = 0
    for (const w of wakes) {
      const landmarks = keepOff.filter((c) => clearOfKeepOff({ x: w.toX, y: 0, z: w.toZ }, [c], 0))
      for (let d = 0; d <= w.length; d += 5) {
        const x = w.fromX + w.ux * d
        const z = w.fromZ + w.uz * d
        for (let i = 0; i < table.count; i++) worstRail = Math.min(worstRail, Math.hypot(x - table.x[i], z - table.z[i]))
        if (!clearOfKeepOff({ x, y: 0, z }, landmarks, 0)) inLandmark++
      }
    }
    expect(worstRail).toBeGreaterThan(SAND_WAKE.clearance - 6)
    expect(inLandmark).toBe(0)
  })

  it('runs its head on the drawn ground, not the height function under it', () => {
    const p = { x: 0, y: 0, z: 0 }
    let worst = 0
    for (const w of wakes) {
      for (let d = 0; d <= w.length; d += 3.7) {
        wakePoint(w, d, SAND_WAKE.headLift, p)
        worst = Math.max(worst, Math.abs(p.y - SAND_WAKE.headLift - groundFn(p.x, p.z)))
      }
    }
    // The drawn ground is linear between grid vertices ~50 apart: samples 5 apart follow it within a unit or two.
    expect(worst).toBeLessThan(2)
  })

  it('reaches its slot at `seconds`, unearthed only until then, and surfaces over `surfaceSeconds`', () => {
    const w = wakes[0]
    expect(wakeDistance(w, 0)).toBe(0)
    expect(wakeDistance(w, w.seconds)).toBe(w.length)
    expect(wakeDistance(w, w.seconds + 5)).toBe(w.length)
    expect(unearths(w, 0)).toBe(true)
    expect(unearths(w, w.seconds - 0.01)).toBe(true)
    expect(unearths(w, w.seconds)).toBe(false)
    expect(surfaced(w, w.seconds - 1)).toBe(0)
    expect(surfaced(w, w.seconds + SAND_WAKE.surfaceSeconds / 2)).toBeCloseTo(0.5)
    expect(surfaced(w, w.seconds + SAND_WAKE.surfaceSeconds)).toBeCloseTo(1)
    // Seconds enough to see and lead it, short enough to be up before its pack slips away.
    expect(w.seconds).toBeGreaterThanOrEqual(2.5)
    expect(w.seconds).toBeLessThanOrEqual(5)
  })

  it('waits at its start until the rider nears its slot, or for at most `maxWaitSeconds`', () => {
    const w = wakes[0]
    const far = SAND_WAKE.startRange + 50
    expect(wakeSetsOff(w, w.toX + far, w.toZ, 0)).toBe(false)
    expect(wakeSetsOff(w, w.toX + far, w.toZ, SAND_WAKE.maxWaitSeconds)).toBe(true)
    expect(wakeSetsOff(w, w.toX, w.toZ + SAND_WAKE.startRange - 50, 0)).toBe(true)
  })

  it('draws bigger with distance past `readRange`, never smaller than life nor past `maxScale`', () => {
    expect(wakeScale(0)).toBe(1)
    expect(wakeScale(SAND_WAKE.readRange)).toBe(1)
    expect(wakeScale(2 * SAND_WAKE.readRange)).toBe(2)
    expect(wakeScale(1e6)).toBe(SAND_WAKE.maxScale)
  })

  it("holds its head's hole and dust apart from every sand of the dunes, as a deuteranope sees them (colourVision.ts)", () => {
    for (const stop of DESERT_RAMP.stops.filter((s) => s.height <= 0.5)) {
      expect(bestContrast([WAKE_HOLE_COLOR, WAKE_DUST_COLOR], stop.color.getHex(), 'deuteranopia')).toBeGreaterThanOrEqual(MIN_DELTA_E)
    }
  })
})
