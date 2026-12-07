import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { HELICOPTER } from '@/entities/bosses/bossSpecs'
import {
  arcFlash, clearDistricts, createGridState, DISTRICT, downRadius, duskAt, GRID_DOWN, litAt, litShare, RELIGHT, relightDistrict, stepGrid,
  upRadius,
} from './grid'

const { substation } = GRID_DOWN
/** The crest at 26 s (`cityTrack.ts`), riding west along z = -840. */
const CREST = { x: 59, z: -840 }
const REACH = 2400

describe('Grid Down (#1406)', () => {
  it("strikes at the airtime crest's beat, on a level that asks for it", () => {
    const level = shippedLevel('level7')
    expect(level.environment.gridDown).toBe(true)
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
    expect(litAt(at(fell.at + RELIGHT.lead + 0.8), fell.x, fell.z)).toBe(1)
    expect(litAt(at(fell.at + RELIGHT.lead + 0.8), 1500, 1500)).toBe(0)
    expect(litShare(at(fell.at + 5), REACH)).toBe(1)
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

  it('relights a district round the Helicopter at each hit on its hub, growing out from it, the city lighting up hit by hit (#1408)', () => {
    expect(DISTRICT.max).toBeGreaterThanOrEqual(HELICOPTER.weakPoints.find((w) => w.id === 'hub')!.hp)
    const state = createGridState()
    const dark = (t: number) => stepGrid(state, t, null)
    dark(50)
    expect(litAt(state, 720, 0)).toBe(0)
    relightDistrict(state, 50, 720, 0)
    expect(litAt(dark(50), 720, 0)).toBe(0)
    expect(litAt(dark(50 + DISTRICT.grow), 720, 0)).toBe(1)
    // The district only: a block well past its radius stays out
    expect(litAt(state, 720 + DISTRICT.radius + 2 * 240, 0)).toBe(0)
    let share = litShare(state, REACH)
    for (let i = 1; i < 12; i++) {
      relightDistrict(state, 50 + i * 0.3, 600 * Math.cos(i * 0.5), 600 * Math.sin(i * 0.5))
      const now = litShare(dark(60), REACH)
      expect(now).toBeGreaterThan(share)
      share = now
    }
    // A ring of twelve round the middle lights a good part of the blocks near it, never the whole city
    expect(litShare(state, 1200)).toBeGreaterThan(0.2)
    expect(share).toBeLessThan(0.4)
    // A restart: none relit
    clearDistricts(state)
    expect(litShare(dark(60), REACH)).toBe(0)
  })
})
