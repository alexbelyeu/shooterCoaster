import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { createHeightFunction, createTerrainSurface, getTerrainMeshSize, sampleTrackPath } from '@/utils/terrainNoise'
import type { Vec3 } from '@/utils/vec3'
import {
  BATTERY,
  BELL_WINDOW,
  FALL_NOTCHES_PER_S,
  RING_NOTCHES,
  RISE_S,
  SHELL_COUNT,
  SHELL_ID_PREFIX,
  STRIKER_PAD_ID,
  STRIKER,
  STRIKER_SIZE,
  STRIKE_GAP_S,
  apexAt,
  createStriker,
  launchAt,
  notchesAt,
  puckFraction,
  resetStriker,
  shellApex,
  shellPosition,
  strike,
} from './ringTheBell'

/** The rider's eye above the rails (level 1's track scale, `parkTrack.ts`). */
const EYE = 6

/** Fires at `hitsPerSecond` from `from` for `seconds`; the level time the bell rang, or null. */
function fire(hitsPerSecond: number, from: number, seconds: number): number | null {
  const s = createStriker()
  for (let k = 0; k * (1 / hitsPerSecond) < seconds; k++) {
    const t = from + k / hitsPerSecond
    if (strike(s, t) === 'rang') return t
  }
  return null
}

describe('the High Striker (#1368)', () => {
  it('drives the puck a notch up per strike and lets it fall back between them', () => {
    const s = createStriker()
    for (let i = 0; i < 5; i++) expect(strike(s, 5 + i * STRIKE_GAP_S)).toBe('up')
    const last = 5 + 4 * STRIKE_GAP_S
    expect(notchesAt(s, last)).toBeCloseTo(5 - 4 * STRIKE_GAP_S * FALL_NOTCHES_PER_S)
    expect(notchesAt(s, last + 1)).toBeCloseTo(notchesAt(s, last) - FALL_NOTCHES_PER_S)
    expect(notchesAt(s, 30)).toBe(0)
    expect(puckFraction(s, last)).toBeCloseTo(notchesAt(s, last) / RING_NOTCHES)
  })

  it('loses a hit while the mallet swings, so a burst is one notch, not the bell', () => {
    const s = createStriker()
    expect(strike(s, 5)).toBe('up')
    for (let i = 1; i < 16; i++) expect(strike(s, 5 + i * (STRIKE_GAP_S / 16))).toBe('lost')
    expect(notchesAt(s, 5)).toBe(1)
    expect(strike(s, 5 + STRIKE_GAP_S)).toBe('up')
  })

  it('rings at RING_NOTCHES, and stays rung with the puck at the bell', () => {
    const s = createStriker()
    // Strikes faster than the fall, which stops once the bell rings.
    let t = 5
    let last: string = 'up'
    for (let i = 0; i < 2 * RING_NOTCHES && last !== 'rang'; i++, t += STRIKE_GAP_S) last = strike(s, t)
    expect(last).toBe('rang')
    expect(s.rungAt).toBeCloseTo(t - STRIKE_GAP_S)
    expect(puckFraction(s, 11)).toBe(1)
    expect(strike(s, 11)).toBe('lost')
    resetStriker(s)
    expect(s.rungAt).toBeNull()
    expect(notchesAt(s, 6)).toBe(0)
  })

  it('rings in a short contest: seconds of hitting, inside the window for a weaker player, never on a trickle (#2009)', () => {
    // Held fire, the blaster's 16 shots a second: the mallet's swing paces it, two seconds from the first hit.
    const held = fire(16, BELL_WINDOW.from, 20)! - BELL_WINDOW.from
    expect(held).toBeGreaterThan(1.5)
    expect(held).toBeLessThan(2.5)
    // The pacing gate's model player, 3 hits a second: over two and a half seconds of climbing, so from the pad's first
    // sight plus a reaction it rings no earlier than 6 s.
    expect(fire(3, BELL_WINDOW.from, 20)! - BELL_WINDOW.from).toBeGreaterThan(2.5)
    // A weaker player, 2 a second, rings within 4.5 s of starting: the ~5 s the lift keeps the pad in view.
    expect(fire(2, BELL_WINDOW.from, 20)! - BELL_WINDOW.from).toBeLessThanOrEqual(4.5)
    // A trickle never gets there.
    expect(fire(0.75, BELL_WINDOW.from, 20)).toBeNull()
  })

  it('takes hits only on the lift hill, before the crest', () => {
    const s = createStriker()
    expect(strike(s, BELL_WINDOW.from - 0.5)).toBe('lost')
    expect(notchesAt(s, BELL_WINDOW.from - 0.5)).toBe(0)
    expect(strike(s, BELL_WINDOW.until)).toBe('lost')
  })

  it("launches its shells after the crest, one at a time, each rising to its apex and gone after it", () => {
    for (let i = 0; i < SHELL_COUNT; i++) {
      expect(launchAt(i)).toBeGreaterThanOrEqual(BELL_WINDOW.until)
      if (i > 0) expect(launchAt(i)).toBeGreaterThan(launchAt(i - 1))
      const at = { x: 0, y: 0, z: 0 }
      expect(shellPosition(i, launchAt(i) - 0.01, 10, at)).toBe(false)
      expect(shellPosition(i, apexAt(i) + 0.01, 10, at)).toBe(false)
      expect(shellPosition(i, launchAt(i), 10, at)).toBe(true)
      expect(at).toEqual({ x: BATTERY.x, y: 10, z: BATTERY.z })
      let lastY = -Infinity
      for (let u = 0; u <= 1; u += 0.1) {
        shellPosition(i, launchAt(i) + u * (apexAt(i) - launchAt(i)), 10, at)
        expect(at.y).toBeGreaterThanOrEqual(lastY)
        lastY = at.y
      }
      const apex = shellApex(i, 10, { x: 0, y: 0, z: 0 })
      shellPosition(i, apexAt(i) - 1e-6, 10, at)
      expect(Math.hypot(at.x - apex.x, at.y - apex.y, at.z - apex.z)).toBeLessThan(1e-3)
      // A long frame from before its launch to past its apex still leaves the shell at its apex, where it bursts (#1455).
      const late = { x: 0, y: 0, z: 0 }
      expect(shellPosition(i, apexAt(i) + RISE_S, 10, late)).toBe(false)
      expect(late).toEqual(apex)
    }
  })
})

/**
 * Level 1's ride by place, not time (the run's clock reaches each place a little later than the ride model's on the
 * lift): the rider's eye at track sample `k` and the way the track runs there.
 */
describe('Ring the Bell on level 1\u2019s ride', () => {
  const level = shippedLevel('level1')
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const heightFn = createHeightFunction(level.biome, sampleTrackPath((t) => curve.getPointAt(t)))
  const groundFn = createTerrainSurface(heightFn, getTerrainMeshSize(level.biome))
  const samples = table.x.length

  /** Degrees off the track's heading at sample `k` (XZ, either side) to `target`, and its elevation from the eye. */
  function sight(k: number, target: Vec3) {
    const next = (k + 1) % samples
    const hx = table.x[next] - table.x[k]
    const hz = table.z[next] - table.z[k]
    const vx = target.x - table.x[k]
    const vz = target.z - table.z[k]
    const yaw = Math.abs(Math.atan2(hx * vz - hz * vx, hx * vx + hz * vz))
    const pitch = Math.atan2(target.y - table.y[k] - EYE, Math.hypot(vx, vz))
    return { yaw: (yaw * 180) / Math.PI, pitch: (pitch * 180) / Math.PI }
  }

  /** Track samples where `test` holds, in order. */
  const where = (test: (x: number, y: number, z: number) => boolean) =>
    Array.from({ length: samples }, (_, k) => k).filter((k) => test(table.x[k], table.y[k], table.z[k]))

  it('has the striker', () => {
    expect(level.mechanics?.highStriker).toBe(true)
  })

  it('stands the striker ahead of the rider up the lift, its pad and bell in view, clear of the rails', () => {
    const foot = groundFn(STRIKER.x, STRIKER.z)
    const pad = { x: STRIKER.x, y: foot + STRIKER_SIZE.padY, z: STRIKER.z }
    const bell = { x: STRIKER.x, y: foot + STRIKER_SIZE.bellY, z: STRIKER.z }
    // The lift's climb (east along z 150), from the foot of the hill to the last 80 units before its top.
    const lift = where((x, y, z) => Math.abs(z - 150) < 2 && x > -100 && x < 230 && y > 25)
    expect(lift.length).toBeGreaterThan(50)
    for (const k of lift) {
      const p = sight(k, pad)
      const b = sight(k, bell)
      expect(p.yaw, `pad yaw at x ${table.x[k].toFixed(0)}`).toBeLessThan(35)
      expect(p.pitch, `pad pitch at x ${table.x[k].toFixed(0)}`).toBeGreaterThan(-30)
      expect(b.yaw).toBeLessThan(35)
      expect(Math.abs(b.pitch)).toBeLessThan(30)
    }
    let nearest = Infinity
    for (let k = 0; k < samples; k++) nearest = Math.min(nearest, Math.hypot(table.x[k] - STRIKER.x, table.z[k] - STRIKER.z))
    expect(nearest).toBeGreaterThan(80)
  })

  it('rises every shell ahead of the rider down the first drop, clear of the rails', () => {
    const groundY = groundFn(BATTERY.x, BATTERY.z)
    // The drop: south down x 400 from the crest's turn to its foot.
    const drop = where((x, y, z) => Math.abs(x - 400) < 2 && z < 60 && z > -330)
    expect(drop.length).toBeGreaterThan(30)
    const at = { x: 0, y: 0, z: 0 }
    for (let i = 0; i < SHELL_COUNT; i++) {
      const apex = shellApex(i, groundY, { x: 0, y: 0, z: 0 })
      for (const k of drop) expect(sight(k, apex).yaw, `shell ${i} from z ${table.z[k].toFixed(0)}`).toBeLessThan(40)
      // From the drop's top the whole rise is in front of a level view.
      for (let t = launchAt(i); t <= apexAt(i); t += 0.1) {
        shellPosition(i, t, groundY, at)
        expect(Math.abs(sight(drop[0], at).pitch), `shell ${i} at ${t.toFixed(1)} s`).toBeLessThan(30)
      }
    }
    let nearest = Infinity
    for (let k = 0; k < samples; k++) nearest = Math.min(nearest, Math.hypot(table.x[k] - BATTERY.x, table.z[k] - BATTERY.z))
    expect(nearest).toBeGreaterThan(50)
  })
})

describe('the test hook (#1682)', () => {
  it('spells out the pad and shell ids it would otherwise import', () => {
    const hook = readFileSync('src/testing/hooks/ringTheBell.ts', 'utf8')
    expect(hook).toContain(`const STRIKER_PAD_ID = '${STRIKER_PAD_ID}'`)
    expect(hook).toContain(`const SHELL_ID_PREFIX = '${SHELL_ID_PREFIX}'`)
  })
})
