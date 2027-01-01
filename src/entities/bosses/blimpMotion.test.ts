import { describe, expect, it } from 'vitest'
import { BLIMP_HATCH, BLIMP_HATCH_DOORS, BLIMP_NIGHT, BLIMP_WEAVE, hatchShut, hatchSwing, hatchTell, lampAt, lampHome, lampLights, lampOnLine, litTau, litX, towStage, waitsForTow, weaveAcross, weaveUp } from './blimpMotion.hot'
import { BLIMP_HANDOFF as H, BLIMP_TOW, CRIPPLED_DROP, CRIPPLED_LURCH, CRIPPLED_PITCH, LURCH_SECONDS, PITCH_SECONDS, crashDrift, crippledDrop, crippledPitch, escapeClimb, whipProgress } from './blimpTow.hot'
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

describe('the lamp on its tow line by night (#2952)', () => {
  const COUNT = BLIMP_LAYOUT.balloons.length
  const ages = Array.from({ length: 400 }, (_, i) => i * 0.05)
  const lit = (age: number, hp: number[]) => hp.map((_, i) => i).filter((i) => lampLights(i, lampAt(age, COUNT), hp, COUNT))

  it('runs down the line and back without a jump, so the rider can lead it', () => {
    expect(lampAt(0, COUNT)).toBe(0)
    expect(lampAt(BLIMP_NIGHT.waitS + (COUNT - 1) * BLIMP_NIGHT.stepS, COUNT)).toBeCloseTo(COUNT - 1)
    expect(lampAt(BLIMP_NIGHT.waitS + 2 * (COUNT - 1) * BLIMP_NIGHT.stepS, COUNT)).toBeCloseTo(0)
    for (const t of ages) expect(Math.abs(lampAt(t + 0.05, COUNT) - lampAt(t, COUNT))).toBeLessThanOrEqual(0.05 / BLIMP_NIGHT.stepS + 1e-9)
  })

  it('runs out to the last balloon from wherever it is, at the same pace, and stays there (#3039)', () => {
    for (const from of [0, 1.5, COUNT - 1]) {
      let lamp = from
      for (let t = 0; t < (COUNT - 1) * BLIMP_NIGHT.stepS + 0.1; t += 0.05) {
        const next = lampHome(lamp, 0.05, COUNT)
        expect(next - lamp).toBeGreaterThanOrEqual(0)
        expect(next - lamp).toBeLessThanOrEqual(0.05 / BLIMP_NIGHT.stepS + 1e-9)
        lamp = next
      }
      expect(lamp).toBe(COUNT - 1)
    }
  })

  it('always lights two of the balloons left, or the last one, so a phone has a second to shoot (#3094)', () => {
    for (const hp of [[3, 3, 3, 3, 3], [0, 3, 0, 0, 3], [3, 0, 0, 0, 0], [0, 0, 0, 0, 1]]) {
      for (const t of ages) {
        const on = lit(t, hp)
        expect(on.length).toBe(Math.min(BLIMP_NIGHT.lit, hp.filter((h) => h > 0).length))
        for (const i of on) expect(hp[i]).toBeGreaterThan(0)
      }
    }
    expect(lit(0, [0, 0, 0, 0, 0])).toEqual([])
  })

  it.each([2, 3])('its balloons fall within 12 s to %i hits a second that follow it', (rate) => {
    const hp = [3, 3, 3, 3, 3]
    let t = 0
    for (; hp.some((h) => h > 0); t += 1 / rate) hp[lit(t, hp)[0]]--
    expect(t).toBeLessThan(12)
  })

  it('lights the balloon it hangs by and the one it is nearer, each beside a gap once those are popped', () => {
    const on = (lamp: number, hp: number[]) => hp.map((_, i) => i).filter((i) => lampLights(i, lamp, hp, COUNT))
    expect(on(1.8, [3, 3, 3, 3, 3])).toEqual([1, 2])
    expect(on(2.2, [3, 3, 3, 3, 3])).toEqual([2, 3])
    expect(on(2, [3, 3, 0, 3, 3])).toEqual([1, 3])
  })

  it('a narrow view crosses with the middle of the balloons it lights', () => {
    const line = BLIMP_LAYOUT.balloons
    expect(litX(2.2, [3, 3, 3, 3, 3], line)).toBe((line[2][0] + line[3][0]) / 2)
    expect(litX(0, [0, 0, 0, 0, 3], line)).toBe(line[4][0])
    expect(litX(2, [3, 3, 0, 3, 3], line)).toBe(line[2][0])
    expect(litX(2.2, [3, 0, 0, 0, 3], line), 'both ends are too far apart for one view: it leans a place from the nearer one').toBe(line[4][0] + Math.sign(line[0][0] - line[4][0]) * 135)
    expect(litX(1.8, [3, 0, 0, 0, 3], line)).toBe(line[1][0])
    expect(litX(0, [0, 0, 0, 0, 0], line)).toBe(0)
  })

  it('a narrow view hurries from one end of the line to the other, and crosses to the next balloon at its usual pace (#3303)', () => {
    const settle = BLIMP_TOW.blendTau
    const line = BLIMP_LAYOUT.balloons
    const last = line.length - 1
    expect(litTau(line[last][0], line[0][0], settle)).toBeLessThan(settle)
    expect(litTau(line[last][0], line[last - 1][0], settle)).toBe(settle)
  })

  it('hangs over each balloon as it lights it', () => {
    BLIMP_LAYOUT.balloons.forEach(([x, y], i) => {
      expect(lampOnLine(0, i, BLIMP_LAYOUT.balloons)).toBeCloseTo(x)
      expect(lampOnLine(1, i, BLIMP_LAYOUT.balloons)).toBeCloseTo(y)
    })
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
    expect(crippledDrop(0.2)).toBeGreaterThan(CRIPPLED_LURCH * 0.5)
    expect(crippledDrop(LURCH_SECONDS)).toBeCloseTo(CRIPPLED_LURCH, 5)
    let last = crippledDrop(LURCH_SECONDS)
    for (const t of [1, 2, 4, 8]) {
      const d = crippledDrop(t)
      expect(d).toBeGreaterThan(last)
      expect(d).toBeLessThan(CRIPPLED_DROP)
      last = d
    }
    expect(crippledPitch(0)).toBe(0)
    expect(crippledPitch(0.3)).toBeGreaterThan(0.15)
    expect(crippledPitch(PITCH_SECONDS)).toBeCloseTo(CRIPPLED_PITCH, 5)
    expect(crippledPitch(10)).toBeCloseTo(CRIPPLED_PITCH, 5)
  })
})

describe('the hand-off back onto the rails (#1890)', () => {
  it('holds the car on the rails a moment, then lets go, its line whipping away', () => {
    expect(whipProgress(0)).toBe(0)
    expect(whipProgress(H.hold)).toBe(0)
    // A whip's crack: over half way in the first quarter, all the way at its end.
    expect(whipProgress(H.hold + H.whipSeconds / 4)).toBeGreaterThan(0.4)
    expect(whipProgress(H.hold + H.whipSeconds)).toBe(1)
    expect(whipProgress(10)).toBe(1)
  })

  it('beaten, drifts as it falls, never past its drift; the carrier climbs away ever faster', () => {
    expect(crashDrift(0)).toBe(0)
    expect(crashDrift(H.driftTau)).toBeGreaterThan(0.6)
    expect(crashDrift(10)).toBeLessThanOrEqual(1)
    expect(escapeClimb(0)).toBe(0)
    expect(escapeClimb(2) - escapeClimb(1)).toBeGreaterThan(escapeClimb(1))
  })

  // Level 1: let go at the tow's end, 520 ahead of the rider with its hull about `side` right of the line of sight (a
  // little short of it while it swings there), it crashes `back` nearer: clear of the rails and
  // in the narrowest view (a portrait phone) while the car rides on. That phone centres the parts left
  // instead (`towCentre`, #3015), so the hull may fall up to a cell's offset either side of the line of sight.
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
    const { hullX, cells } = BLIMP_LAYOUT
    for (const swung of [H.side - 60, H.side - 30, H.side, 0, ...cells.map(([x]) => hullX - x)]) {
      const x = eye.x + hx * (BLIMP_TOW.ahead - H.back) - hz * swung
      const z = eye.z + hz * (BLIMP_TOW.ahead - H.back) + hx * swung
      // Along the hull, across the view: nowhere over the rails.
      for (const along of [-BLIMP_LAYOUT.hullRx, 0, BLIMP_LAYOUT.hullRx]) {
        const near = Math.min(...rails.map((p) => Math.hypot(p.x - (x - hz * along), p.z - (z + hx * along))))
        expect(near, `${swung} right, ${along} along`).toBeGreaterThan(2 * BLIMP_LAYOUT.hullR)
      }
      // In the view from its fall to after the crash, the car riding on.
      for (const since of [0.5, 1, 1.5, 2, 2.5, 3]) {
        const t = tAtDistance(table, riddenAt(profile, end + since))
        const p = curve.getPointAt(t)
        const f = curve.getTangentAt(t)
        const off = Math.abs(Math.atan2(hzCross(f.x, f.z, x - p.x, z - p.z), f.x * (x - p.x) + f.z * (z - p.z))) * (180 / Math.PI)
        expect(off, `${swung} right, ${since} s on`).toBeLessThan(MIN_HORIZONTAL_FOV / 2 - 5)
      }
    }
  })
})

function hzCross(ax: number, az: number, bx: number, bz: number): number {
  return ax * bz - az * bx
}
