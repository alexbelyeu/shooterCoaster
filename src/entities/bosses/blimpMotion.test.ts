import { describe, expect, it } from 'vitest'
import { BLIMP_HATCH, BLIMP_HATCH_DOORS, BLIMP_WEAVE, hatchShut, hatchSwing, hatchTell, towStage, waitsForTow, weaveAcross, weaveUp } from './blimpMotion.hot'
import { BLIMP_CRIPPLED as C, BLIMP_HANDOFF as H, BLIMP_TOW, crashDrift, crippledDrop, crippledPitch, escapeClimb, handoffStage, whipProgress } from './blimpTow.hot'
import { BLIMP_LAYOUT } from './bossSpecs'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { distanceAtT, tAtDistance } from '@/track/arcLength.hot'
import { towOf } from '@/track/mechanics'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt, secondsAtRidden } from '@/track/ridePhysics.hot'
import { MIN_HORIZONTAL_FOV } from '@/track/cameraFov.hot'

describe('the Golden Blimp fights back (#1059)', () => {
  it('weaves from where it arrives, within its half-widths', () => {
    expect(weaveAcross(0)).toBe(0)
    expect(weaveUp(0)).toBe(0)
    let across = 0
    for (let t = 0; t < 20; t += 0.1) across = Math.max(across, Math.abs(weaveAcross(t)))
    expect(across).toBeGreaterThan(0.9 * BLIMP_WEAVE.across)
    expect(across).toBeLessThanOrEqual(BLIMP_WEAVE.across)
  })

  it('opens the hatch at once, then shuts it between windows', () => {
    expect(hatchShut(0)).toBe(false)
    expect(hatchShut(BLIMP_HATCH.openS - 0.01)).toBe(false)
    expect(hatchShut(BLIMP_HATCH.openS + 0.01)).toBe(true)
    expect(hatchShut(BLIMP_HATCH.period + 0.01)).toBe(false)
  })

  it('swings its doors open in the tell before each window and slams them after (#1889)', () => {
    const { openS, period } = BLIMP_HATCH
    const { tell, slam } = BLIMP_HATCH_DOORS
    // The tell and the slam both fit in the shut gap, so the doors are shut between them.
    expect(tell + slam).toBeLessThan(period - openS)
    expect(hatchSwing(-1)).toBe(0)
    expect(hatchSwing(0)).toBe(1)
    expect(hatchSwing(openS - 0.01)).toBe(1)
    expect(hatchSwing(openS + slam / 2)).toBeCloseTo(0.5)
    expect(hatchSwing(openS + slam + 0.01)).toBe(0)
    expect(hatchSwing(period - tell / 2)).toBeCloseTo(0.5)
    expect(hatchSwing(period + 0.01)).toBe(1)
    expect(hatchTell(openS + slam + 0.01)).toBe(false)
    expect(hatchTell(period - tell / 2)).toBe(true)
    expect(hatchTell(0.1)).toBe(false)
    expect(hatchTell(-0.1)).toBe(false)
  })
})

describe('the Golden Blimp carries the car over the tow (#1426)', () => {
  const tow = { from: 0.87, to: 0.94 }

  it('tells "Hold on!" short of the tow, carries the car over it and lets go at its end', () => {
    expect(towStage(0.8, tow.from, tow.to, 0.02)).toBe('before')
    expect(towStage(0.86, tow.from, tow.to, 0.02)).toBe('holdOn')
    expect(towStage(0.87, tow.from, tow.to, 0.02)).toBe('carried')
    expect(towStage(0.93, tow.from, tow.to, 0.02)).toBe('carried')
    expect(towStage(0.94, tow.from, tow.to, 0.02)).toBe('after')
  })

  it('waits for the tow only when it arrives near it, so a blimp summoned from the station can still be beaten', () => {
    expect(waitsForTow(0.79, tow.from, tow.to, 0.16)).toBe(true)
    expect(waitsForTow(0.9, tow.from, tow.to, 0.16)).toBe(true)
    expect(waitsForTow(0.02, tow.from, tow.to, 0.16)).toBe(false)
    expect(waitsForTow(0.95, tow.from, tow.to, 0.16)).toBe(false)
  })
})

describe('a Blimp beaten on the cable (16 Dec)', () => {
  it('goes down at once: lurches, keeps sinking to its drop and never past it, its nose going over', () => {
    expect(crippledDrop(0)).toBe(0)
    expect(crippledDrop(0.2)).toBeGreaterThan(C.lurch * 0.5)
    expect(crippledDrop(C.lurchSeconds)).toBeCloseTo(C.lurch, 5)
    let last = crippledDrop(C.lurchSeconds)
    for (const t of [1, 2, 4, 8]) {
      const d = crippledDrop(t)
      expect(d).toBeGreaterThan(last)
      expect(d).toBeLessThan(C.drop)
      last = d
    }
    expect(crippledPitch(0)).toBe(0)
    expect(crippledPitch(0.3)).toBeGreaterThan(0.15)
    expect(crippledPitch(C.pitchSeconds)).toBeCloseTo(C.pitch, 5)
    expect(crippledPitch(10)).toBeCloseTo(C.pitch, 5)
  })
})

describe('the hand-off back onto the rails (#1890)', () => {
  it('holds the car on the rails a moment, then lets go, its line whipping away', () => {
    expect(handoffStage(0)).toBe('held')
    expect(handoffStage(H.hold - 0.01)).toBe('held')
    expect(handoffStage(H.hold + 0.01)).toBe('whip')
    expect(handoffStage(H.hold + H.whipSeconds)).toBe('free')
    expect(whipProgress(0)).toBe(0)
    expect(whipProgress(H.hold)).toBe(0)
    // A whip's crack: over half way in the first quarter, all the way at its end.
    expect(whipProgress(H.hold + H.whipSeconds / 4)).toBeGreaterThan(0.4)
    expect(whipProgress(H.hold + H.whipSeconds)).toBe(1)
    expect(whipProgress(10)).toBe(1)
  })

  it('beaten, drifts as it falls, never past its drift; unbeaten, climbs away ever faster', () => {
    expect(crashDrift(0)).toBe(0)
    expect(crashDrift(H.driftTau)).toBeGreaterThan(0.6)
    expect(crashDrift(10)).toBeLessThanOrEqual(1)
    expect(escapeClimb(0)).toBe(0)
    expect(escapeClimb(2) - escapeClimb(1)).toBeGreaterThan(escapeClimb(1))
  })

  // Level 1: let go at the tow's end, 520 ahead of the rider with its hull 80 left of the line of sight (`GONDOLA_ASIDE`), it
  // crashes `aside` to the right and `back` nearer: clear of the rails and in the narrowest view (a portrait phone) while the car rides on.
  it("crashes in level 1 clear of the track and inside the rider's view", () => {
    const track = shippedLevel('level1').track
    const curve = createTrackCurve(track)
    const table = buildArcTable(curve)
    const profile = rideProfile(table, rideModel(track, table), 65)
    const tow = towOf(track.mechanics)!
    const end = secondsAtRidden(profile, distanceAtT(table, tow.to))
    const rails = Array.from({ length: 2000 }, (_, i) => curve.getPointAt(i / 2000))
    const eye = curve.getPointAt(tow.to)
    const d = curve.getTangentAt(tow.to)
    const hx = d.x / Math.hypot(d.x, d.z)
    const hz = d.z / Math.hypot(d.x, d.z)
    for (const left of [40, 80, 120]) {
      const side = H.aside - left
      const x = eye.x + hx * (BLIMP_TOW.ahead - H.back) - hz * side
      const z = eye.z + hz * (BLIMP_TOW.ahead - H.back) + hx * side
      // Along the hull, across the view: nowhere over the rails.
      for (const along of [-BLIMP_LAYOUT.hullRx, 0, BLIMP_LAYOUT.hullRx]) {
        const near = Math.min(...rails.map((p) => Math.hypot(p.x - (x - hz * along), p.z - (z + hx * along))))
        expect(near, `${left} left, ${along} along`).toBeGreaterThan(2 * BLIMP_LAYOUT.hullR)
      }
      // In the view from its fall to after the crash, the car riding on.
      for (const since of [0.5, 1, 1.5, 2, 2.5, 3]) {
        const t = tAtDistance(table, riddenAt(profile, end + since))
        const p = curve.getPointAt(t)
        const f = curve.getTangentAt(t)
        const off = Math.abs(Math.atan2(hzCross(f.x, f.z, x - p.x, z - p.z), f.x * (x - p.x) + f.z * (z - p.z))) * (180 / Math.PI)
        expect(off, `${left} left, ${since} s on`).toBeLessThan(MIN_HORIZONTAL_FOV / 2 - 5)
      }
    }
  })
})

function hzCross(ax: number, az: number, bx: number, bz: number): number {
  return ax * bz - az * bx
}
