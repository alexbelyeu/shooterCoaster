import { describe, expect, it } from 'vitest'
import { SHRINE_MASK } from '@/levels/scoring'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { WATERFALL_DRY } from '@/levels/environments/shared/waterfall'
import { CLIFF, CLIFF_RADIUS } from './config'
import { CURTAIN, curtainCrossings, curtainRadius } from './curtain'
import {
  DRY_END,
  DRY_SOFT,
  DRY_S,
  GATE,
  GATE_WINDOW,
  HITS_TO_SHUT,
  MASK_COUNT,
  MASK_SIZE,
  SHRINE,
  SHRINE_WAKE,
  createSluice,
  dryFront,
  gateOpen,
  GLYPH_GLOW,
  glyphCentre,
  glyphGlow,
  glyphHalo,
  hitGate,
  maskCentre,
  resetSluice,
  sheetDown,
  shrineLive,
  shrinePoint,
  slabDrop,
  wetAt,
} from './sluice'

const IN_WINDOW = (GATE_WINDOW.from + GATE_WINDOW.until) / 2

describe('the sluice gate (#1416)', () => {
  it('shuts on its last hit inside the window, and takes none outside it or once shut', () => {
    const s = createSluice()
    expect(hitGate(s, 10, GATE_WINDOW.from - 0.01)).toBe(false)
    expect(s.hits).toBe(0)
    for (let i = 1; i < HITS_TO_SHUT; i++) expect(hitGate(s, 15, IN_WINDOW)).toBe(false)
    expect(hitGate(s, 16, IN_WINDOW)).toBe(true)
    expect(s.shutAt).toBe(16)
    expect(gateOpen(s, IN_WINDOW)).toBe(false)
    expect(hitGate(s, 17, IN_WINDOW)).toBe(false)
    resetSluice(s)
    expect(s).toEqual(createSluice())
    expect(gateOpen(s, GATE_WINDOW.until)).toBe(false)
  })

  it('dries the sheet from the lip down after it shuts, and the masks go live once it is dry', () => {
    const s = createSluice()
    expect(dryFront(s, 30)).toBe(0)
    for (const down of [0, 0.5, 1]) expect(wetAt(dryFront(s, 30), down)).toBe(1)
    s.shutAt = 20
    expect(dryFront(s, 19)).toBe(0)
    expect(slabDrop(s, 20)).toBe(0)
    expect(slabDrop(s, 21)).toBe(1)
    const mid = dryFront(s, 20 + DRY_S / 2)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(DRY_END / 2) // the last water gathers speed as it falls
    expect(wetAt(mid, 0)).toBe(0)
    expect(wetAt(mid, 1)).toBe(1)
    expect(shrineLive(s, 20 + DRY_S * 0.9, SHRINE_WAKE)).toBe(false)
    const dry = dryFront(s, 20 + DRY_S)
    expect(dry).toBeCloseTo(DRY_END)
    for (const down of [0, 0.5, 1]) expect(wetAt(dry, down)).toBe(0)
    expect(shrineLive(s, 20 + DRY_S, SHRINE_WAKE)).toBe(true)
    expect(shrineLive(s, 20 + DRY_S, SHRINE_WAKE - 0.01)).toBe(false)
    // The curtain's shader draws the same edge.
    expect(WATERFALL_DRY.soft).toBe(DRY_SOFT)
  })
})

describe("the falls' gate and shrine on level 8's ride (#1416)", () => {
  const track = shippedLevel('level8').track
  const table = buildArcTable(createTrackCurve(track))
  const profile = rideProfile(table, rideModel(track, table), 60)
  const rate = (profile.length - 1) / 60
  /** The ride's second at track progress `t` (the model ride, `rideProfile`). */
  const secondAt = (t: number) => {
    let i = 0
    while (i < table.count - 1 && table.t[i] < t) i++
    const s = table.s[i]
    let k = 0
    while (k < profile.length - 1 && profile[k] < s) k++
    return k / rate
  }
  const [into] = curtainCrossings(table)
  const radiusOff = (p: { x: number; z: number }) => Math.hypot(p.x - CLIFF.x, p.z - CLIFF.z)
  const offArc = (p: { x: number; z: number }) => {
    const a = Math.atan2(p.x - CLIFF.x, p.z - CLIFF.z) - CURTAIN.bearing
    return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))
  }

  it('closes its window with time for the sheet to dry before the car reaches it', () => {
    expect(secondAt(table.t[into.index]) - secondAt(GATE_WINDOW.until)).toBeGreaterThanOrEqual(DRY_S)
    expect(secondAt(GATE_WINDOW.until) - secondAt(GATE_WINDOW.from)).toBeGreaterThan(8)
  })

  it('stands the gate on the lip over the sheet, its glyph clear of the cliff', () => {
    const glyph = glyphCentre(0, { x: 0, y: 0, z: 0 })
    expect(offArc(glyph)).toBeLessThan(CURTAIN.halfSpan)
    expect(radiusOff(glyph)).toBeGreaterThan(CLIFF_RADIUS * 0.98)
    expect(radiusOff(glyph)).toBeLessThan(CURTAIN.lip)
    expect(glyphCentre(1, { x: 0, y: 0, z: 0 }).y).toBe(glyph.y - GATE.lift)
  })

  it('cuts the shrine behind the sheet, inside its span, clear of the car', () => {
    const corners = [-1, 1].flatMap((side) => [0, SHRINE.height].map((up) => shrinePoint(side * (SHRINE.halfWidth + 8), up, 10, { x: 0, y: 0, z: 0 })))
    const masks = Array.from({ length: MASK_COUNT }, (_, i) => maskCentre(i, { x: 0, y: 0, z: 0 }))
    for (const p of [...corners, ...masks]) {
      expect(offArc(p)).toBeLessThan(CURTAIN.halfSpan)
      expect(radiusOff(p)).toBeLessThan(curtainRadius(p.y - 70) - 40)
      let nearest = Infinity
      for (let i = 0; i < table.count; i++) nearest = Math.min(nearest, Math.hypot(table.x[i] - p.x, table.y[i] - p.y, table.z[i] - p.z))
      expect(nearest).toBeGreaterThan(15)
    }
    expect(MASK_COUNT).toBe(SHRINE_MASK.count)
    // Masks a hand apart, so a hit takes one.
    for (let i = 0; i < MASK_COUNT; i++) {
      for (let j = i + 1; j < MASK_COUNT; j++) {
        const [a, b] = [masks[i], masks[j]]
        expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(2 * MASK_SIZE.hitRadius)
      }
    }
  })

  it('lets the car ride through no water once the sheet is dry: it crosses at a height the front has passed', () => {
    for (const c of curtainCrossings(table)) expect(wetAt(DRY_END, sheetDown(table.y[c.index]))).toBe(0)
  })

  it('beats the glyph and its halo while it waits, and dulls it once shut (#2080)', () => {
    const s = createSluice()
    const over = Array.from({ length: 60 }, (_, i) => glyphGlow(s, i / 60 / GLYPH_GLOW.rate, 0))
    expect(Math.min(...over)).toBeCloseTo(1, 2)
    expect(Math.max(...over)).toBeGreaterThan(1 + GLYPH_GLOW.depth * 0.95)
    expect(glyphGlow(s, 0, 1)).toBeCloseTo(1 + GLYPH_GLOW.hitKick)
    expect(glyphHalo(s, 0.5 / GLYPH_GLOW.rate)).toBeCloseTo(GLYPH_GLOW.haloOpacity)
    expect(glyphHalo(s, 0)).toBeGreaterThan(0)
    s.shutAt = 3
    expect(glyphGlow(s, 4, 0)).toBe(GLYPH_GLOW.shut)
    expect(glyphHalo(s, 4)).toBe(0)
  })
})
