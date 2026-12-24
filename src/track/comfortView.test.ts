import { describe, expect, it } from 'vitest'
import { riddenAt } from './ridePhysics.hot'
import { rideModel, rideProfile } from './ridePhysics'
import { buildArcTable } from './arcLength'
import { createTrackCurve } from './curves/createTrackCurve'
import { shippedLevels } from '@/levels/shippedLevels'
import { COMFORT_MAX_PITCH_DEG, comfortLook, createComfortHeading, resetComfortHeading, viewUp } from './comfortView.hot'
import { fovWithSpeed } from './cameraFov.hot'
import { effectiveShakeScale } from '@/combat/screenShake.hot'
import type { Vec3Like } from './cameraRig.hot'

const DEG = Math.PI / 180
const v = (x = 0, y = 0, z = 0): Vec3Like => ({ x, y, z })
const len = (a: Vec3Like) => Math.hypot(a.x, a.y, a.z)

/** A vertical loop in the x-y plane entered heading +x: at angle θ from the bottom, the look and the rails' up. */
const loopAt = (theta: number) => ({ look: v(Math.cos(theta), Math.sin(theta), 0), up: v(-Math.sin(theta), Math.cos(theta), 0) })

describe('comfortView (#1823)', () => {
  it('keeps world-up on a banked turn and through an inversion; the seat up when off', () => {
    const banked = v(Math.sin(40 * DEG), Math.cos(40 * DEG), 0)
    const inverted = v(0, -1, 0)
    expect(viewUp(banked, true, v())).toEqual(v(0, 1, 0))
    expect(viewUp(inverted, true, v())).toEqual(v(0, 1, 0))
    expect(viewUp(banked, false, v())).toEqual(banked)
  })

  it('rides a loop upright: heading held forward, level at the top, pitch never past the cap', () => {
    const heading = createComfortHeading()
    const out = v()
    let maxPitch = 0
    for (let i = 0; i <= 360; i++) {
      const { look } = loopAt(i * DEG)
      comfortLook(look, heading, out)
      expect(len(out)).toBeCloseTo(1, 6)
      expect(heading.x).toBeCloseTo(1, 6)
      maxPitch = Math.max(maxPitch, Math.abs(Math.asin(out.y)) / DEG)
    }
    expect(maxPitch).toBeCloseTo(COMFORT_MAX_PITCH_DEG, 6)
    comfortLook(loopAt(Math.PI).look, heading, out)
    expect(out.x).toBeCloseTo(1, 6)
    expect(out.y).toBeCloseTo(0, 6)
  })

  it('rides a zero-g roll facing forward: rolling about the look changes nothing', () => {
    const heading = createComfortHeading()
    const out = v()
    for (let i = 0; i <= 360; i += 10) {
      comfortLook(v(0, 0, -1), heading, out)
      expect(out.z).toBeCloseTo(-1, 6)
    }
  })

  it('follows a turn and starts over after a reset', () => {
    const heading = createComfortHeading()
    const out = v()
    for (let a = 0; a <= 180; a += 2) comfortLook(v(Math.cos(a * DEG), 0, Math.sin(a * DEG)), heading, out)
    expect(out.x).toBeCloseTo(-1, 6)
    resetComfortHeading(heading)
    comfortLook(v(1, 0, 0), heading, out)
    expect(out.x).toBeCloseTo(1, 6)
  })

  it('holds the heading through a near-vertical look', () => {
    const heading = createComfortHeading()
    const out = v()
    comfortLook(v(0, 0, 1), heading, out)
    comfortLook(v(0.01, Math.sqrt(1 - 0.0001), 0), heading, out)
    expect(heading.z).toBeCloseTo(1, 3)
  })

  it('with it on the FOV is the base FOV and the shake 0 whatever the level', () => {
    for (const level of ['off', 'reduced', 'full'] as const) {
      const scale = effectiveShakeScale(level, false, true)
      expect(scale).toBe(0)
      expect(fovWithSpeed(80, 1, scale, 1, 1, 1)).toBe(80)
    }
  })
})

describe('reduced camera motion on the shipped rides (#2557)', () => {
  it.each(shippedLevels().map((l) => [l.id, l.track] as const))('%s: the held view faces the way the car goes whenever it is upright', (_id, track) => {
    const curve = createTrackCurve(track)
    const table = buildArcTable(curve)
    const profile = rideProfile(table, rideModel(track, table), 60)
    const heading = createComfortHeading()
    const out = { x: 0, y: 0, z: 0 }
    const backwards: number[] = []
    for (let k = 0; k < 59 * 60; k++) {
      const t = (riddenAt(profile, k / 60) / table.length) % 1
      const look = curve.getTangentAt(t)
      comfortLook(look, heading, out)
      const upright = !curve.getUpAt || curve.getUpAt(t).y > 0.5
      if (upright && Math.abs(look.y) < 0.5 && look.x * out.x + look.z * out.z < 0) backwards.push(k / 60)
    }
    expect(backwards).toEqual([])
  })
})
