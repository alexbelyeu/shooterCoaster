import { describe, expect, it } from 'vitest'
import { getAllLevels, getLevelConfig } from '@/levels/LevelRegistry'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { BLOCKOUT_BOXES, PIT, distanceToBox, toBlockout, type Vec3 } from './blockout'
import { flipAt } from '@/entities/spawning/padFlight.hot'
import { CRASH_PADS, FLIGHTS, PAD, PADS, PAD_OPENED, PAD_YAW, padOpen } from './crashPads'
import { GYM_TRACK, RAIL_CLEARANCE } from './gymTrack'
import { GYM_SCALE } from './scale'

const curve = createTrackCurve(GYM_TRACK)
const track = Array.from({ length: 4000 }, (_, i) => {
  const p = curve.getPointAt(i / 4000)
  return toBlockout({ x: p.x, y: p.y, z: p.z })
})
/** The Shield's face over the pit's west end (blockout z), the wall the rats must not fly into. */
const SHIELD_FACE = 38.4

/** A pad's open footprint, folded half and flat half, as points on its top (blockout metres). */
function footprint(c: Vec3): Vec3[] {
  const b = toBlockout(c)
  const points: Vec3[] = []
  for (let a = -PAD.w / 2; a <= (3 * PAD.w) / 2 + 1e-9; a += PAD.w / 4) {
    for (const s of [-PAD.d / 2, 0, PAD.d / 2]) {
      points.push({ x: b.x + a * Math.cos(PAD_YAW) + s * Math.sin(PAD_YAW), y: b.y + PAD.h, z: b.z - a * Math.sin(PAD_YAW) + s * Math.cos(PAD_YAW) })
    }
  }
  return points
}

describe('the crash pads (#1394)', () => {
  it('lie inside the pit, open or shut, clear of the rails and of every blockout piece', () => {
    for (const c of PADS) {
      for (const p of footprint(c)) {
        expect(p.x).toBeGreaterThan(PIT.minX + 0.5)
        expect(p.x).toBeLessThan(PIT.maxX - 0.5)
        expect(p.z).toBeGreaterThan(PIT.minZ + 0.5)
        expect(p.z).toBeLessThan(SHIELD_FACE - 0.5)
        const rails = Math.min(...track.map((t) => Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z)))
        expect(rails).toBeGreaterThanOrEqual(RAIL_CLEARANCE)
        expect(Math.min(...BLOCKOUT_BOXES.map((box) => distanceToBox(box, p)))).toBeGreaterThan(0.2)
      }
    }
  })

  it('throw each rat high over the pit for about 2 s and land it on the mats inside its walls', () => {
    expect(FLIGHTS).toHaveLength(2 * PADS.length)
    const out = { x: 0, y: 0, z: 0 }
    for (const f of FLIGHTS) {
      expect(f.airtime).toBeGreaterThan(1.8)
      expect(f.airtime).toBeLessThan(2.5)
      let top = -Infinity
      for (let t = 0; t < f.airtime; t += 0.05) {
        expect(flipAt(f, t, out)).toBe(false)
        top = Math.max(top, out.y)
      }
      expect((top - f.from.y) / GYM_SCALE).toBeGreaterThan(4.9)
      expect(flipAt(f, f.airtime + 1, out)).toBe(true)
      expect(out.y / GYM_SCALE).toBeCloseTo(PIT.floorY + PIT.mats, 5)
      // Its path is straight in x / z, so its ends bound it.
      for (const p of [f.from, out].map(toBlockout)) {
        expect(p.x).toBeGreaterThan(PIT.minX + 1)
        expect(p.x).toBeLessThan(PIT.maxX - 1)
        expect(p.z).toBeGreaterThan(PIT.minZ + 1)
        expect(p.z).toBeLessThan(SHIELD_FACE - 1)
      }
    }
  })

  it('fan the two rats of a pad apart: their own apex, their own side', () => {
    for (let p = 0; p < PADS.length; p++) {
      const [a, b] = [FLIGHTS[2 * p], FLIGHTS[2 * p + 1]]
      expect(a.v.y).not.toBeCloseTo(b.v.y, 0)
      const across = (f: (typeof FLIGHTS)[number]) => f.v.x * Math.cos(PAD_YAW) - f.v.z * Math.sin(PAD_YAW)
      const side = (f: (typeof FLIGHTS)[number]) => f.v.x * Math.sin(PAD_YAW) + f.v.z * Math.cos(PAD_YAW)
      expect(Math.sign(side(a))).toBe(-Math.sign(side(b)))
      expect(across(a)).toBeGreaterThan(0)
      expect(across(b)).toBeGreaterThan(0)
    }
  })

  it("seat only level 6's rats, a trackside wave's, on no more seats than the pads have", () => {
    const asked = getAllLevels().flatMap((l) => l.enemies.filter((w) => w.pads).map((w) => [l.id, w.type, w.formation, w.perch]))
    expect(asked).toEqual([['level6', 'rat', undefined, undefined]])
    expect(getLevelConfig('level6')!.enemies.find((w) => w.pads)!.pads).toBeLessThanOrEqual(FLIGHTS.length)
  })

  it('opens both seats of a pad, and only those, once its buckle is shot', () => {
    expect(CRASH_PADS.map((s) => s.flight)).toEqual(FLIGHTS)
    PAD_OPENED[1] = true
    expect(CRASH_PADS.map((s) => s.opened())).toEqual(FLIGHTS.map((_, seat) => seat >> 1 === 1))
    PAD_OPENED[1] = false
  })

  it('springs a pad open from folded to flat in its open time, never past flat', () => {
    expect(padOpen(0)).toBe(0)
    expect(padOpen(PAD.openSeconds)).toBe(1)
    expect(padOpen(10)).toBe(1)
    let last = 0
    for (let t = 0; t <= PAD.openSeconds; t += 0.02) {
      expect(padOpen(t)).toBeGreaterThanOrEqual(last)
      last = padOpen(t)
    }
  })
})
