import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { biomeHeightFunction } from '@/levels/environments/biomeRegistry'
import { buildArcTable } from '@/track/arcLength'
import { indexAtT, tAtLoopDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { getTrackDimensions } from '@/track/trackDimensions'
import { ENTRY_SECONDS_MAX, rideAheadOfWaves } from '@/entities/spawning/rideAhead'
import { formationSlots } from '@/entities/spawning/formations'
import { placeFormationWave } from '@/entities/spawning/formationWave'
import { trackPoint } from '@/entities/spawning/riderView'
import { sampleTrackPath } from '@/utils/terrainNoise'
import { drawnTerrain } from '@/utils/thinTerrain'
import { createRng } from '@/utils/rng'
import {
  BLOCK,
  BLOCK_CENTRE_Y,
  BLOCK_SIZE,
  CRACK_HITS,
  FLING_RADIUS,
  ICE_BLOCK_ID,
  ICE_WINDOW,
  RUN,
  STOP_S,
  crack,
  crackFraction,
  createMammoth,
  flings,
  iceOpen,
  mammothPose,
  resetMammoth,
  rideSeconds,
  type MammothPose,
} from './mammoth'

const pose = (): MammothPose => ({ x: 0, z: 0, heading: 0, scale: 1, running: false })

describe('the Mammoth in the Glacier (#1383)', () => {
  it('bursts at CRACK_HITS hits inside its window, and takes none outside it', () => {
    const s = createMammoth()
    expect(crack(s, ICE_WINDOW.from - 0.1)).toBe(false)
    expect(crack(s, ICE_WINDOW.until)).toBe(false)
    expect(s.hits).toBe(0)
    for (let i = 1; i < CRACK_HITS; i++) expect(crack(s, 25)).toBe(false)
    expect(crackFraction(s)).toBeCloseTo((CRACK_HITS - 1) / CRACK_HITS)
    expect(crack(s, 25.5)).toBe(true)
    expect(s.freedAt).toBe(25.5)
    expect(iceOpen(s, 26)).toBe(false)
    expect(crackFraction(s)).toBe(1)
    resetMammoth(s)
    expect(s.freedAt).toBeNull()
    expect(crackFraction(s)).toBe(0)
  })

  it('stays in its block unless freed, and flings nothing standing still', () => {
    const p = mammothPose(34, null, pose())
    expect(p.running).toBe(false)
    expect(Math.hypot(p.x - BLOCK.x, p.z - BLOCK.z)).toBeLessThan(1)
    expect(flings(p, p.x, 0, p.z, 0)).toBe(false)
    const freed = mammothPose(RUN.from - 0.5, 25, pose())
    expect(freed.running).toBe(false)
    expect(freed.heading).toBe(p.heading)
    expect(mammothPose(34, 25, pose()).running).toBe(true)
    expect(mammothPose(RUN.until + 5, 25, pose()).running).toBe(false)
  })

  it('flings what stands near its path on the ground, not what flies over it', () => {
    const p = mammothPose(34, 25, pose())
    expect(flings(p, p.x + 30, 36, p.z, 0)).toBe(true)
    expect(flings(p, p.x + 30, 120, p.z, 0)).toBe(false)
    expect(flings(p, p.x + FLING_RADIUS, 36, p.z, 0)).toBe(false)
  })
})

/** Level 4's shipped ride by level second (`rideProfile`): the rider's eye, the track's heading, the terrain. */
describe('the Mammoth on level 4’s ride', () => {
  const level = shippedLevel('level4')
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const speeds = rideModel(level.track, table)
  const profile = rideProfile(table, speeds, 60)
  const trackSamples = sampleTrackPath((t) => curve.getPointAt(t))
  const groundFn = drawnTerrain(level.biome, biomeHeightFunction(level.biome, trackSamples), trackSamples).surface
  const { trackScale } = getTrackDimensions(level.track)
  const indexAt = (s: number) => indexAtT(table, tAtLoopDistance(table, profile[Math.round(s * 10)]))

  /** Degrees off the track's heading at level second `s` to (x, y, z), and whether the terrain hides it from the eye. */
  function sight(s: number, x: number, y: number, z: number) {
    const i = indexAt(s)
    const j = (i + 1) % table.count
    const eye = { x: table.x[i], y: table.y[i] + 8, z: table.z[i] }
    const dx = x - eye.x
    const dz = z - eye.z
    const off = Math.atan2(dx, dz) - Math.atan2(table.x[j] - table.x[i], table.z[j] - table.z[i])
    const yaw = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * (180 / Math.PI)
    let hidden = false
    for (let u = 0.05; u < 0.95 && !hidden; u += 0.02) hidden = groundFn(eye.x + dx * u, eye.z + dz * u) > eye.y + (y - eye.y) * u
    return { yaw, hidden }
  }

  /** The nearest rail (XZ) to (x, z) of those less than `clear` over the ground: the ones a body there would run into. */
  function railGap(x: number, z: number, clear: number) {
    let gap = Infinity
    for (let k = 0; k < table.count; k++) {
      if (table.y[k] - groundFn(table.x[k], table.z[k]) < clear) gap = Math.min(gap, Math.hypot(table.x[k] - x, table.z[k] - z))
    }
    return gap
  }

  it('shows the block ahead of the approach for over three and a half seconds of its window, clear of the rails', () => {
    const y = groundFn(BLOCK.x, BLOCK.z) + BLOCK_CENTRE_Y
    let seen = 0
    for (let s = ICE_WINDOW.from; s < ICE_WINDOW.until; s += 0.1) {
      const v = sight(s, BLOCK.x, y, BLOCK.z)
      if (v.yaw < 35 && !v.hidden) seen += 0.1
    }
    expect(seen).toBeGreaterThan(3.5)
    expect(railGap(BLOCK.x, BLOCK.z, 200)).toBeGreaterThan(BLOCK_SIZE.halfWidth + 40)
  })

  it('runs on the ride’s own clock (#2330): `rideSeconds` keeps the shipped ride’s time from the break-out to the boss', () => {
    for (let s = 29; s <= 41; s += 0.5) expect(rideSeconds(tAtLoopDistance(table, profile[Math.round(s * 10)])), `${s} s`).toBeCloseTo(s, 0)
  })

  it('shows the seat its flank round the ring, and is behind the seat before the Yeti rises (#2330)', () => {
    const p = pose()
    for (let s = 32.5; s <= RUN.until; s += 0.25) {
      const i = indexAt(s)
      mammothPose(s, 25, p)
      const off = p.heading - Math.atan2(p.x - table.x[i], p.z - table.z[i])
      expect(Math.abs(Math.sin(off)), `${s} s`).toBeGreaterThan(0.9)
    }
    const slowMoLag = 1
    for (let s = level.boss!.at! - slowMoLag; s <= 43; s += 0.5) {
      mammothPose(s, 25, p)
      expect(sight(s, p.x, 0, p.z).yaw, `${s} s`).toBeGreaterThan(90)
    }
  })

  it('leads the car round the helix in view from 32 s, clear of the rails it could hit', () => {
    const p = pose()
    let hidden = 0
    for (let s = 32; s <= RUN.until; s += 0.25) {
      mammothPose(s, 25, p)
      const v = sight(s, p.x, groundFn(p.x, p.z) + 25, p.z)
      expect(v.yaw, `${s.toFixed(2)} s`).toBeLessThan(25)
      if (v.hidden) hidden += 0.25
    }
    // Its legs dip behind a rise of the outer floor for a moment near the end (~37.75 s); the probe sights 25 up.
    expect(hidden).toBeLessThanOrEqual(0.5)
    for (let s = RUN.from; s <= RUN.until + STOP_S; s += 0.1) {
      mammothPose(s, 25, p)
      expect(railGap(p.x, p.z, 70), `${s.toFixed(1)} s`).toBeGreaterThan(60)
    }
  })

  it('charges through some of the brutes, not the whole pack', () => {
    const wave = level.enemies.find((w) => w.waveLabel === 'Brutes!')!
    const rides = rideAheadOfWaves(table, speeds, level.enemies, level.boss?.at, trackScale)
    const riderIndex = indexAt(wave.spawnDelay!)
    const placed = placeFormationWave({
      table,
      riderIndex,
      camera: trackPoint(table, riderIndex),
      formation: 'line',
      origin: wave.formationOrigin,
      type: wave.type,
      groundFn,
      slots: formationSlots('line', wave.count, createRng(1337), wave.formationSpread),
      ride: rides[level.enemies.indexOf(wave)],
    })
    const p = pose()
    // Once they have risen out of the snow; a brute stands 36 over the ground.
    const flung = placed.filter(({ position: b }) => {
      for (let s = wave.spawnDelay! + ENTRY_SECONDS_MAX - 0.5; s < RUN.until + STOP_S; s += 0.05) {
        if (flings(mammothPose(s, 25, p), b.x, groundFn(b.x, b.z) + 36, b.z, groundFn(b.x, b.z))) return true
      }
      return false
    })
    // Where they stand as placed: in the game they march and the rider shoots the nearest first, so the count the
    // stampede flings is the review's `mammoth: … flung N` (4 at seed 1337), not this one.
    expect(flung.length).toBeGreaterThanOrEqual(2)
    expect(flung.length).toBeLessThanOrEqual(wave.count / 2)
  })
})

describe('the e2e hook', () => {
  it('spells out the ice block id the module exports', () => {
    const hook = readFileSync('src/testing/hooks/mammoth.ts', 'utf8')
    expect(hook).toContain(`const ICE_BLOCK_ID = '${ICE_BLOCK_ID}'`)
  })
})
