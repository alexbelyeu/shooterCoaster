import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import type { Vec3 } from '@/utils/vec3'
import { AIRSHIP } from './config'
import {
  BAIL_OUT,
  CARGO,
  CRATE_COUNT,
  CRATE_ID_PREFIX,
  HELIX_CENTRE,
  LINE_COUNT,
  SHACKLE_ID_PREFIX,
  SHACKLE_WINDOW,
  type ShipPose,
  crateDropAt,
  bailOutAt,
  cratePosition,
  createMoorings,
  cutLine,
  gondolaPoint,
  resetMoorings,
  shacklePoint,
  shipPose,
} from './airshipRelease'

describe('slipping the moorings (#1399)', () => {
  it('releases the ship only once all three lines are cut, inside the window', () => {
    const s = createMoorings()
    expect(cutLine(s, 0, SHACKLE_WINDOW.from - 1)).toBe(false)
    expect(s.cut[0]).toBe(false)
    expect(cutLine(s, 0, 28)).toBe(false)
    expect(cutLine(s, 0, 28.1)).toBe(false)
    expect(cutLine(s, 1, 28.5)).toBe(false)
    expect(s.releasedAt).toBeNull()
    expect(cutLine(s, 2, 29)).toBe(true)
    expect(s.releasedAt).toBe(29)
    resetMoorings(s)
    expect(s.cut).toEqual([false, false, false])
    expect(s.releasedAt).toBeNull()
    cutLine(s, 0, 30)
    cutLine(s, 1, 30)
    expect(cutLine(s, 2, SHACKLE_WINDOW.until)).toBe(false)
    expect(s.releasedAt).toBeNull()
  })

  it('drops no crate from a moored ship, every crate from one released by 31 s, and only the later ones after', () => {
    const at = { x: 0, y: 0, z: 0 }
    for (let i = 0; i < CRATE_COUNT; i++) {
      expect(cratePosition(i, null, crateDropAt(i) + 1, at)).toBe(false)
      expect(cratePosition(i, 31, crateDropAt(i) + 1, at)).toBe(true)
      expect(cratePosition(i, 28, crateDropAt(i) - 0.01, at)).toBe(false)
    }
    expect(cratePosition(0, SHACKLE_WINDOW.until - 0.01, crateDropAt(0) + 1, at)).toBe(false)
    expect(cratePosition(CRATE_COUNT - 1, SHACKLE_WINDOW.until - 0.01, crateDropAt(CRATE_COUNT - 1) + 1, at)).toBe(true)
  })

  it('bails the raiders out with the first crate, or at once from a ship released after it', () => {
    expect(bailOutAt(SHACKLE_WINDOW.from)).toBe(crateDropAt(0))
    expect(bailOutAt(SHACKLE_WINDOW.until - 0.01)).toBe(crateDropAt(0))
    expect(bailOutAt(CARGO.first + 2)).toBe(CARGO.first + 2)
  })
})

describe('Slip the Moorings on level 9’s ride', () => {
  const level = shippedLevel('level9')
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve, 2048)
  const profile = rideProfile(buildArcTable(curve), rideModel(level.track, buildArcTable(curve)), 60)
  const samples = table.x.length
  const EYE = 8

  /** The nearest the rails come to `p`. */
  function clearance(p: Vec3): number {
    let d = Infinity
    for (let k = 0; k < samples; k++) d = Math.min(d, Math.hypot(table.x[k] - p.x, table.y[k] - p.y, table.z[k] - p.z))
    return d
  }

  /** The rider's eye and heading at level second `s`. */
  function rider(s: number) {
    const t = tAtDistance(table, profile[Math.round(s * 10)])
    return { p: curve.getPointAt(t), d: curve.getTangentAt(t) }
  }

  /** Whether `target` is in a level view ahead of the rider at `s`: within 45° of its heading and 30° of level. */
  function inView(s: number, target: Vec3): boolean {
    const { p, d } = rider(s)
    const vx = target.x - p.x
    const vz = target.z - p.z
    const yaw = Math.abs(Math.atan2(d.x * vz - d.z * vx, d.x * vx + d.z * vz))
    const pitch = Math.atan2(target.y - p.y - EYE, Math.hypot(vx, vz))
    return yaw < Math.PI / 4 && Math.abs(pitch) < Math.PI / 6 && Math.hypot(vx, vz) < 700
  }

  it('has the moorings', () => {
    expect(level.environment.moorings).toBe(true)
  })

  it('centres the helix where the ship drifts', () => {
    for (let s = 35; s <= 39; s += 0.5) {
      const { p } = rider(s)
      expect(Math.hypot(p.x - HELIX_CENTRE.x, p.z - HELIX_CENTRE.z), `${s} s`).toBeGreaterThan(220)
      expect(Math.hypot(p.x - HELIX_CENTRE.x, p.z - HELIX_CENTRE.z), `${s} s`).toBeLessThan(340)
    }
  })

  it('shows the shackles ahead of the rider on the run into the corkscrew', () => {
    const at = { x: 0, y: 0, z: 0 }
    for (let i = 0; i < LINE_COUNT; i++) {
      shacklePoint(i, at)
      for (let s = 27; s <= 29.5; s += 0.5) expect(inView(s, at), `shackle ${i} at ${s} s`).toBe(true)
      expect(clearance(at)).toBeGreaterThan(60)
    }
  })

  it('keeps the ship clear of the rails moored and all the way over the helix, whenever it is released', () => {
    const pose: ShipPose = { x: 0, y: 0, z: 0, yaw: 0 }
    const p = { x: 0, y: 0, z: 0 }
    for (const released of [null, SHACKLE_WINDOW.from, 28, SHACKLE_WINDOW.until - 0.01]) {
      for (let t = 24; t <= 50; t += 0.5) {
        shipPose(released, t, pose)
        for (let k = 0; k <= 10; k++) {
          // Along the envelope's axis from its nose, its radius there.
          const f = k / 10
          const r = AIRSHIP.radius * Math.sqrt(1 - (2 * f - 1) ** 2)
          p.x = pose.x - Math.sin(pose.yaw) * AIRSHIP.length * f
          p.y = pose.y
          p.z = pose.z - Math.cos(pose.yaw) * AIRSHIP.length * f
          expect(clearance(p) - r, `released ${released}, ${t} s, ${f} along`).toBeGreaterThan(20)
        }
        expect(clearance(gondolaPoint(pose, p)), `gondola, released ${released}, ${t} s`).toBeGreaterThan(40)
      }
    }
  })

  it('keeps crates falling ahead of the rider round the helix', () => {
    const at = { x: 0, y: 0, z: 0 }
    // Each crate sweeps through the view in ~1.5 s as the car turns, so one drops every 0.65 s.
    const seen: number[] = []
    for (let s = 35; s <= 40; s += 0.5) {
      let n = 0
      for (let i = 0; i < CRATE_COUNT; i++) if (cratePosition(i, 30, s, at) && inView(s, at)) n++
      seen.push(n)
    }
    expect(Math.min(...seen), `crates in view 35–40 s: ${seen.join(' ')}`).toBeGreaterThanOrEqual(1)
    expect(seen.reduce((a, b) => a + b) / seen.length).toBeGreaterThan(1.4)
    for (const released of [SHACKLE_WINDOW.from, 28, SHACKLE_WINDOW.until - 0.01]) {
      for (let i = 0; i < CRATE_COUNT; i++) {
        for (let t = crateDropAt(i); cratePosition(i, released, t, at); t += 0.1) {
          expect(clearance(at), `crate ${i} at ${t.toFixed(1)} s, released ${released}`).toBeGreaterThan(25)
        }
      }
    }
  })

  it('sends the bailing raiders to spots clear of the rails', () => {
    for (const spot of BAIL_OUT.spots) expect(clearance(spot)).toBeGreaterThan(120)
  })
})

describe('the e2e hook', () => {
  it('spells out the shackle and crate id prefixes the module exports', () => {
    const hook = readFileSync('src/testing/e2eHook.tsx', 'utf8')
    expect(hook).toContain(`const CRATE_ID_PREFIX = '${CRATE_ID_PREFIX}'`)
    expect(hook).toContain(`const SHACKLE_ID_PREFIX = '${SHACKLE_ID_PREFIX}'`)
  })
})
