import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { sampleAtOrAfter } from '@/track/setPieces'
import { shippedLevel } from '@/levels/shippedLevels'
import { CROSSING, WAKERS, WAKE_EASE, lakeCrossing, wakerLight, wakerPlace } from './lakeCrossing'
import { mineLayout, mirrorY, mirroredBeam, shiftBell, type Beam, type Crystal, type Drip } from './mineLayout'
import { stopeWorks } from './stopeWorks'
import { FLOOR_Y, STOPE, hallFloor, lakeDepthShare, stopeShare, wakeStrength } from './config'

type V3 = [number, number, number]

describe("what level 10's car passes (#2776)", () => {
  const table = buildArcTable(createTrackCurve(shippedLevel('level10').track))
  const bell = shiftBell(table)
  const into = { beams: [] as Beam[], lanterns: [] as V3[], crystals: [] as Crystal[], pulleys: [] as V3[], drips: [] as Drip[] }
  lakeCrossing(table, bell, into)

  it('stands the hoist and the crystal gate in the lake', () => {
    const gate = into.crystals.filter((c) => c.radius < 15) // the wider ones are the vein in the drift
    expect(gate).toHaveLength(CROSSING.gate.ribs * 4)
    for (const [x, , z] of [...into.beams.map((b) => b.a), ...gate.map((c) => c.at), ...into.lanterns]) {
      expect(lakeDepthShare(x, z), `${Math.round(x)}, ${Math.round(z)}`).toBeGreaterThan(0)
    }
  })

  it('takes the hoist and every rib of the gate over the rails, in an upright phone’s view', () => {
    const pasts = [CROSSING.hoist.past, ...Array.from({ length: CROSSING.gate.ribs }, (_, k) => CROSSING.gate.past + k * CROSSING.gate.every)]
    const tops: V3[] = [
      ...into.beams.flatMap((b) => [b.a, b.b]),
      ...into.crystals.map((c): V3 => [c.at[0] + c.dir[0] * c.height, c.at[1] + c.dir[1] * c.height, c.at[2] + c.dir[2] * c.height]),
    ]
    for (const past of pasts) {
      const i = sampleAtOrAfter(table, bell + past)
      const over = tops.filter(([x, y, z]) => y > table.y[i] + 80 && Math.hypot(x - table.x[i], z - table.z[i]) < 40)
      expect(over.length, `at ${past}`).toBeGreaterThanOrEqual(2)
    }
  })

  it('mirrors a beam about the water', () => {
    const beam: Beam = { a: [1, 40, 2], b: [3, 90, 4], thick: 5 }
    expect(mirroredBeam(beam)).toEqual({ a: [1, mirrorY(40), 2], b: [3, mirrorY(90), 4], thick: 5 })
  })

  it('grows the bow wave from the shore and lets it die back there, never popping (#2811)', () => {
    let full = 0
    for (let i = 1; i < table.count; i++) {
      const strength = wakeStrength(table.x[i], table.z[i])
      const step = Math.abs(strength - wakeStrength(table.x[i - 1], table.z[i - 1]))
      expect(step / (table.s[i] - table.s[i - 1]), `at ${Math.round(table.s[i])}`).toBeLessThan(0.02)
      if (lakeDepthShare(table.x[i], table.z[i]) <= 0) expect(strength).toBe(0)
      if (strength === 1) full += table.s[i] - table.s[i - 1]
    }
    expect(full).toBeGreaterThan(1000)
  })

  it('runs the drift over the stope for about two seconds, its rails and carts standing clear of the pit', () => {
    let over = 0
    for (let i = 1; i < table.count; i++) if (stopeShare(table.x[i], table.z[i]) > 0) over += table.s[i] - table.s[i - 1]
    expect(over).toBeGreaterThan(300)
    expect(hallFloor(STOPE.x, STOPE.z)).toBeLessThan(-200)
    const layout = mineLayout(table)
    for (const c of layout.carts) expect(stopeShare(c.x, c.z)).toBeLessThan(0)
    for (const b of layout.beams.filter((l) => l.ore)) expect(stopeShare(b.a[0], b.a[2])).toBeLessThan(0)
  })

  it('wakes the drift’s vein as the car comes out over the stope and the lake’s gate after the hoist, each lit until the car is past it, with no flash (#3200)', () => {
    const [vein, gate] = WAKERS
    const over = sampleAtOrAfter(table, bell + vein.from + WAKE_EASE)
    expect(stopeShare(table.x[over], table.z[over])).toBeGreaterThan(0)
    expect(gate.from).toBeGreaterThan(CROSSING.hoist.past)
    // The frame loop swaps one for the other at the bell: both are dark there.
    for (const w of WAKERS) expect(wakerLight(w, 0)).toBe(0)
    for (const [w, ribs] of [[vein, into.crystals.filter((c) => c.radius === 15)], [gate, into.crystals.filter((c) => c.radius < 15)]] as const) {
      for (let past = w.from + WAKE_EASE; past <= w.to; past += 10) expect(wakerLight(w, past), `${past}`).toBe(1)
      // The car does at most 200 a second.
      for (let past = w.from - 5; past < w.to + 200; past++) expect(Math.abs(wakerLight(w, past + 1) - wakerLight(w, past))).toBeLessThan(1 / 100)
      const [x, y, z] = wakerPlace(table, bell, w)
      // `crystalMaterial` brightens what is within 250.
      for (const c of ribs) expect(Math.hypot(c.at[0] - x, c.at[1] - y, c.at[2] - z)).toBeLessThan(250)
    }
  })

  it('stands the scaffolds and their lanterns down the stope, clear of the rails and the pit walls (#3179)', () => {
    const works = { beams: [] as Beam[], lanterns: [] as V3[], crystals: [] as Crystal[] }
    stopeWorks(works)
    const spots = [...works.beams.flatMap((b) => [b.a, b.b]), ...works.lanterns, ...works.crystals.map((c) => c.at)]
    expect(Math.min(...spots.map(([x, , z]) => stopeShare(x, z)))).toBeGreaterThan(0.15)
    let nearest = Infinity
    for (const [x, , z] of spots) for (let i = 0; i < table.count; i++) nearest = Math.min(nearest, Math.hypot(x - table.x[i], z - table.z[i]))
    expect(nearest).toBeGreaterThan(30)
    expect(Math.min(...works.lanterns.map((l) => l[1]))).toBeLessThan(FLOOR_Y - 180)
    for (const c of works.crystals) expect(c.at[1] + c.height).toBeLessThan(FLOOR_Y - 100)
  })
})
