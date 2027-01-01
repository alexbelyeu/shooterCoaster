import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { HELICOPTER } from '@/entities/bosses/bossSpecs'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { trackExtent } from '../../shared/trackScatter'
import { litShare as shareOf } from '@/testing/litShare'
import { CITY_REACH } from './cityLayout'
import { STREET_GRID } from './config'
import { arcFlash, clearDistricts, createGridState, DISTRICT, downRadius, duskAt, GRID_DOWN, LAMP_SURGE, layoutDistricts, litAt, RELIGHT, relightDistrict, SMOKE, SMOKE_CLEARS, smokeAt, smokeLeft, stepGrid, strikeLampSurge, SURGE, surgeLevel, SURGES, type GridState, upRadius } from './grid'

const { substation } = GRID_DOWN
/** The crest at 26 s (`cityTrack.ts`), riding west along z = -840. */
const CREST = { x: 59, z: -840 }
const HELIX = { x: -840, z: -600, radius: 240 }
const REACH = 2400
const table = buildArcTable(createTrackCurve(shippedLevel('level7').track))

const litShare = (state: GridState, reach: number) => shareOf({ litAt: (x, z) => litAt(state, x, z), pitch: STREET_GRID.pitch, reach })

describe('Grid Down (#1406)', () => {
  it("strikes at the airtime crest's beat, on a level that asks for it", () => {
    const level = shippedLevel('level7')
    expect(level.mechanics?.gridDown).toBe(true)
    const beats = level.track.ride === 'v2' ? level.track.rideV2!.beats!.map((b) => b.second) : []
    expect(beats).toContain(GRID_DOWN.at)
  })

  it('grows the front from the substation at its speed, from a beat after the arc', () => {
    expect(downRadius(GRID_DOWN.at - 1)).toBeLessThan(-1e6)
    expect(downRadius(GRID_DOWN.at + GRID_DOWN.lead)).toBeCloseTo(0)
    expect(downRadius(GRID_DOWN.at + GRID_DOWN.lead + 2)).toBeCloseTo(2 * GRID_DOWN.speed)
    expect(upRadius(null, 60)).toBeLessThan(-1e6)
    expect(upRadius(50, 49)).toBeLessThan(-1e6)
    expect(upRadius(50, 50 + RELIGHT.lead + 1)).toBeCloseTo(RELIGHT.speed)
  })

  it('puts the city out from the substation, past the car within about 3 s, the whole city within 6', () => {
    const state = createGridState()
    const at = (t: number) => stepGrid(state, t, null)
    expect(litShare(at(GRID_DOWN.at - 0.1), REACH)).toBe(1)
    expect(litAt(at(GRID_DOWN.at + 0.5), substation.x, substation.z)).toBeLessThan(1)
    // The car's block goes out between 1 and 3.5 s after the arc: the rider sees the front coming
    expect(litAt(at(GRID_DOWN.at + 1), CREST.x, CREST.z)).toBe(1)
    expect(litAt(at(GRID_DOWN.at + 3.5), CREST.x, CREST.z)).toBe(0)
    expect(litShare(at(GRID_DOWN.at + 2), REACH)).toBeGreaterThan(0.2)
    expect(litShare(at(GRID_DOWN.at + 2), REACH)).toBeLessThan(0.9)
    expect(litShare(at(GRID_DOWN.at + 6.5), REACH)).toBe(0)
    expect(litShare(at(59), REACH)).toBe(0)
  })

  it('fades a block out over its fade, never a blink', () => {
    const state = createGridState()
    const levels: number[] = []
    for (let t = GRID_DOWN.at; t < GRID_DOWN.at + 4; t += 1 / 60) levels.push(litAt(stepGrid(state, t, null), CREST.x, CREST.z))
    const steps = levels.slice(1).map((l, i) => levels[i] - l)
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(0)
    // At 60 fps no frame drops it by more than a frame's share of the fade
    expect(Math.max(...steps)).toBeLessThanOrEqual(1 / (60 * GRID_DOWN.fade) + 1e-9)
    expect(levels.filter((l) => l > 0 && l < 1).length).toBeGreaterThanOrEqual(Math.floor(60 * GRID_DOWN.fade) - 1)
  })

  it('goes block by block: a block is all one lit amount, its neighbours apart', () => {
    const state = stepGrid(createGridState(), GRID_DOWN.at + 1.8, null)
    expect(litAt(state, -600, -720)).toBe(litAt(state, -600 + 100, -720 - 100))
    const row = [-1200, -960, -720, -480, -240].map((x) => litAt(state, x, -960))
    expect(new Set(row).size).toBeGreaterThan(1)
  })

  it('brings the power back out from where the boss falls, all of it', () => {
    const state = createGridState()
    const fell = { at: 52, x: -1081, z: 200 }
    const at = (t: number) => stepGrid(state, t, fell.at, fell.x, fell.z)
    expect(litShare(at(fell.at + 0.2), REACH)).toBe(0)
    expect(litAt(at(fell.at + RELIGHT.lead + 0.6), fell.x, fell.z)).toBe(1)
    expect(litAt(at(fell.at + RELIGHT.lead + 0.6), 1500, 1500)).toBe(0)
    expect(litShare(at(fell.at + 2), REACH)).toBe(1)
  })

  it('darkens the run with the car’s block, on a longer fade, and back on the relight', () => {
    const state = createGridState()
    expect(duskAt(stepGrid(state, GRID_DOWN.at, null), CREST.x, CREST.z)).toBe(0)
    const mid = duskAt(stepGrid(state, GRID_DOWN.at + 3, null), CREST.x, CREST.z)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
    expect(duskAt(stepGrid(state, GRID_DOWN.at + 6, null), CREST.x, CREST.z)).toBe(1)
    expect(duskAt(stepGrid(state, 60, 50, CREST.x, CREST.z), CREST.x, CREST.z)).toBe(0)
  })

  it('flashes once at the arc and is gone within a second', () => {
    expect(arcFlash(GRID_DOWN.at - 0.01)).toBe(0)
    expect(arcFlash(GRID_DOWN.at + 0.04)).toBeGreaterThan(0.7)
    expect(arcFlash(GRID_DOWN.at + 0.95)).toBe(0)
    const samples = Array.from({ length: 60 }, (_, i) => arcFlash(GRID_DOWN.at + 0.05 + i / 60))
    expect(samples.every((v, i) => i === 0 || v <= samples[i - 1])).toBe(true)
  })

  it('relights the dark district nearest the Helicopter at each hit on its hub, growing out from its middle (#1408, #2099)', () => {
    const state = createGridState()
    layoutDistricts(state, REACH)
    const dark = (t: number) => stepGrid(state, t, null)
    dark(50)
    expect(litAt(state, 720, 0)).toBe(0)
    relightDistrict(state, 50, 720, 0)
    const lit = () => state.districts.filter((d) => d.at !== Infinity).sort((a, b) => a.at - b.at)
    const { x, z } = lit()[0]
    expect(Math.hypot(x - 720, z)).toBeLessThanOrEqual((DISTRICT.span * REACH) / Math.SQRT2 + 1)
    expect(litAt(dark(50), x, z)).toBe(0)
    expect(litAt(dark(50 + DISTRICT.grow), x, z)).toBe(1)
    const half = (DISTRICT.span * REACH) / 2 - 120
    for (const [dx, dz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) expect(litAt(state, x + dx * half, z + dz * half)).toBe(1)
    expect(litAt(state, x + 2 * DISTRICT.span * REACH, z)).toBe(0)
    relightDistrict(state, 51, 720, 0)
    expect(lit().map((d) => [d.x, d.z])).toEqual([[x, z], expect.not.arrayContaining([x, z])])
  })

  it("wins back a block of the city at every hit, about two thirds of it by the hub's last (#2099)", () => {
    const hp = HELICOPTER.weakPoints.find((w) => w.id === 'hub')!.hp
    const reach = trackExtent(table) * CITY_REACH
    const state = createGridState()
    layoutDistricts(state, reach)
    expect(state.cellCount).toBeGreaterThan(hp)
    expect(state.cellCount).toBeLessThanOrEqual(DISTRICT.max)
    expect(DISTRICT.max).toBeGreaterThanOrEqual(hp)
    const dark = (t: number) => stepGrid(state, t, null)
    expect(litShare(dark(43), reach)).toBe(0)
    const shares = [0]
    for (let i = 0; i < hp; i++) {
      const a = i * 0.45
      relightDistrict(state, 43 + i * 0.5, 900 * Math.cos(a), -600 + 900 * Math.sin(a))
      shares.push(litShare(dark(43 + i * 0.5 + DISTRICT.grow), reach))
    }
    for (let i = 1; i < shares.length; i++) expect(shares[i] - shares[i - 1]).toBeGreaterThan(0.015)
    expect(shares[hp]).toBeGreaterThan(0.6)
    expect(shares[hp]).toBeLessThan(0.9)
    expect(litShare(stepGrid(state, 53, 51, 0, -600), reach)).toBe(1)
    clearDistricts(state)
    expect(litShare(dark(60), reach)).toBe(0)
  })
})

describe("the sunrise's smoke (#3180)", () => {
  it('goes over the sun and off it again, never a blink', () => {
    for (const { from, to } of SMOKE.puffs) {
      expect([smokeAt(from), smokeAt(to)]).toEqual([0, 0])
      expect(smokeAt((from + to) / 2)).toBe(1)
      for (let t = from; t < to; t += 0.1) expect(Math.abs(smokeAt(t + 0.1) - smokeAt(t))).toBeLessThan(0.2)
    }
  })

  it('comes up with the arc, and not before (#3205)', () => {
    expect(smokeAt(GRID_DOWN.at - 0.1)).toBe(0)
    expect(smokeAt(GRID_DOWN.at + SMOKE.fade)).toBe(1)
  })

  it('clears off the sun behind the Helicopter, half by his first seconds and then all, never a jump (#3302)', () => {
    expect(smokeLeft(SMOKE_CLEARS.from)).toBe(1)
    expect(smokeLeft(SMOKE_CLEARS.to)).toBe(SMOKE_CLEARS.left)
    expect(smokeLeft(SMOKE_CLEARS.out.to)).toBe(0)
    for (let t = SMOKE_CLEARS.from; t < 60; t += 0.1) {
      const step = smokeLeft(t) - smokeLeft(t + 0.1)
      expect(step).toBeGreaterThanOrEqual(0)
      expect(step).toBeLessThan(0.05)
    }
  })

  it('has the amber surge ahead of the lift lit behind it', () => {
    const { surge, surgeLevel: level } = stepGrid(createGridState(), SMOKE.puffs[0].to - SMOKE.fade, null)
    expect([surge, level]).toEqual([SURGES[1], 1])
  })
})

describe('the surges (#2461)', () => {
  const { life } = SURGE

  it('come one at a time, and are over soon after the Helicopter arrives', () => {
    expect(SURGE.rise + SURGE.fall).toBeLessThan(life)
    SURGES.forEach(({ at, life: own }, i) => expect(at + (own ?? life)).toBeLessThanOrEqual((SURGES[i + 1]?.at ?? 41) + 1e-9))
  })

  it('light the sky down the avenue, ahead of the lift and behind the substation, and no street while the power is on (#3152)', () => {
    const early = SURGES.filter((s) => s.at < GRID_DOWN.at + 2)
    expect(early.map((s) => s.size > 1)).toEqual([true, true, true])
    expect(early[1].at).toBeLessThan(GRID_DOWN.at - 2 * life)
    expect(early[2].at).toBeGreaterThanOrEqual(GRID_DOWN.at)
    expect(stepGrid(createGridState(), 5, null).surgeLevel).toBe(0)
    expect(stepGrid(createGridState(), early[0].at + SURGE.rise, null).surge).toBe(early[0])
  })

  it('swell and die, never a blink: at most a fifth of full light in a tenth of a second', () => {
    expect(surgeLevel(0)).toBe(0)
    expect(surgeLevel(SURGE.rise)).toBe(1)
    expect(surgeLevel(life)).toBe(0)
    for (let age = 0; age < life; age += 0.05) expect(Math.abs(surgeLevel(age + 0.1) - surgeLevel(age))).toBeLessThan(0.2)
  })

  it('one behind the skyline stands clear of the blocks it would light, and never follows another while the helix turns (#2474)', () => {
    const sky = SURGES.map((s) => s.size > 1)
    expect(sky.filter(Boolean)).toHaveLength(5)
    SURGES.forEach(({ x, z }, i) => {
      if (!sky[i]) return
      if (i > 2) expect(sky[i - 1]).toBe(false)
      expect(Math.hypot(x - HELIX.x, z - HELIX.z) - HELIX.radius).toBeGreaterThan(3 * SURGE.radius)
    })
  })

  it("the searchlight's goes up behind the Helicopter as it is shot out, whenever that is, and not again after a restart (#3139)", () => {
    const state = createGridState()
    expect(stepGrid(state, 60, null).surgeLevel).toBe(0)
    strikeLampSurge(state, 44, 0, -500, 0, 0)
    expect([state.lampSurge.x, state.lampSurge.z]).toEqual([0, -500 - LAMP_SURGE.beyond])
    const lit = stepGrid(state, 44 + SURGE.rise, null)
    expect(lit.surge).toBe(state.lampSurge)
    expect(lit.surgeLevel).toBeCloseTo(1)
    expect(stepGrid(state, 44 + life, null).surgeLevel).toBeCloseTo(0)
    expect(stepGrid(state, SURGES[0].at + SURGE.rise, null).surge).toBe(SURGES[0])
    expect(stepGrid(state, 44 + SURGE.rise, null).surgeLevel).toBe(0)
  })

  it('leave the grid down: the blocks stay out for the traffic and the sky', () => {
    const street = SURGES[4]
    const { x, z } = street
    const state = stepGrid(createGridState(), street.at + SURGE.rise, null)
    expect(state.surge).toBe(street)
    expect(state.surgeLevel).toBeCloseTo(1)
    expect(litAt(state, x, z)).toBe(0)
  })
})
