import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { planDistance, planTimeAt } from '@/track/rideV2.hot'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { shippedLevel } from '@/levels/shippedLevels'
import { ENTRY_SECONDS_MAX } from '@/entities/spawning/spawnPlacement'
import { CART_LOOP, ORE_STAMP, hallFloor, lakeDepthShare } from './config'
import { barSection, compile } from '@/audio/scrim/score'
import { GHOST_SHIFT, catchArc, machineStart, scoreMeter, shiftGhosts, shiftLanterns } from './ghostShift'
import { STAMP_CLOCK, type StampClock, cartAngle, cartPlaces, cartYaw, headPhase, stampLift, stampLifts, tickStampClock } from './ghostShift.hot'
import { scores } from './scores'
import { shiftBell } from './mineLayout'
import { STORYBOARD } from './mineTrack'

describe("level 10's Ghost Shift (#1411)", () => {
  const level = shippedLevel('level10')
  const table = buildArcTable(createTrackCurve(level.track))
  const plan = rideModel(level.track, table).plan!
  const bell = shiftBell(table)
  const lanterns = shiftLanterns(table, bell)
  const second = (s: number) => planTimeAt(plan, s)
  const offRails = (x: number, z: number) => {
    let d = Infinity
    for (let i = 0; i < table.count; i++) d = Math.min(d, Math.hypot(table.x[i] - x, table.z[i] - z))
    return d
  }

  it('rings the bell as the drift opens into the cavern', () => {
    expect(Math.abs(second(bell) - STORYBOARD.cavern)).toBeLessThan(1)
  })

  it('runs the front down the line ahead of the car at its set pace', () => {
    expect(catchArc(bell, bell - 100)).toBe(bell)
    expect(catchArc(bell, bell + 400)).toBe(bell + 400 / GHOST_SHIFT.lead)
  })

  it('catches every cold lantern in order down the line, all of them by ~3 s into the cavern', () => {
    expect(lanterns).toHaveLength(GHOST_SHIFT.lanterns.count)
    for (let k = 1; k < lanterns.length; k++) expect(lanterns[k].catchS).toBeGreaterThan(lanterns[k - 1].catchS)
    expect(lanterns[0].catchS).toBeGreaterThan(bell)
    const last = lanterns[lanterns.length - 1].catchS
    expect(last).toBeLessThanOrEqual(bell + GHOST_SHIFT.allCaught)
    expect(second(last)).toBeLessThan(STORYBOARD.cavern + 3.5)
    for (const { at: [x, y, z] } of lanterns) {
      expect(offRails(x, z)).toBeGreaterThan(40)
      expect(y).toBeGreaterThan(hallFloor(x, z) + 20)
    }
    const lastLanternS = bell + GHOST_SHIFT.lanterns.first + (GHOST_SHIFT.lanterns.count - 1) * GHOST_SHIFT.lanterns.every
    expect(second(lastLanternS)).toBeLessThan(STORYBOARD.geode)
  })

  it("frees the level's ghost lanterns from every other one as it catches, ahead of the car when the wave comes", () => {
    const slots = shiftGhosts(lanterns)
    const wave = getLevelConfig('level10')!.enemies.find((w) => w.breakOut)!
    expect(wave.type).toBe('ghostLantern')
    expect(wave.waveLabel).toBe("Shift's On!")
    expect(slots).toHaveLength(wave.count)
    for (let k = 1; k < slots.length; k++) expect(slots[k].breakS).toBeGreaterThan(slots[k - 1].breakS)
    for (const slot of slots) expect(slot.to.y).toBeGreaterThan(slot.from.y)
    expect(planDistance(plan, (wave.spawnDelay ?? 0))).toBeLessThan(slots[0].breakS + 200)
    expect(planDistance(plan, (wave.spawnDelay ?? 0) + ENTRY_SECONDS_MAX)).toBeGreaterThan(bell - 400)
  })

  it('starts the carts and the stamp as the front passes them, on the dry rock clear of the rails', () => {
    const carts = machineStart(table, bell, CART_LOOP.x, CART_LOOP.z)
    const stamp = machineStart(table, bell, ORE_STAMP.x, ORE_STAMP.z)
    for (const start of [carts, stamp]) {
      expect(start).toBeGreaterThan(bell)
      expect(second(start)).toBeLessThan(STORYBOARD.geode)
    }
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const x = CART_LOOP.x + CART_LOOP.rx * Math.cos(a)
      const z = CART_LOOP.z + CART_LOOP.rz * Math.sin(a)
      expect(offRails(x, z)).toBeGreaterThan(150)
      expect(lakeDepthShare(x, z)).toBeLessThan(0)
    }
    expect(offRails(ORE_STAMP.x, ORE_STAMP.z)).toBeGreaterThan(300)
    expect(lakeDepthShare(ORE_STAMP.x, ORE_STAMP.z)).toBeLessThan(0)
  })
})

describe("the Ghost Shift's machines (#1825)", () => {
  const meter = scoreMeter(scores.level10)

  it("keeps level 10's own bar when no score plays, read from its score: a seven-eight at 176", () => {
    const bar = barSection(compile(scores.level10))!
    expect(meter.beats).toBe(bar.beats)
    expect(meter.beatS).toBeCloseTo(bar.barDur / bar.beats, 9)
    expect(meter).toEqual({ beatS: 60 / 176, beats: 7 })
  })

  it('rests each head on the ore, lifts it, holds it up and drops it back by the end of its bar', () => {
    expect(stampLift(0)).toBe(0)
    expect(stampLift(0.1)).toBe(0)
    expect(stampLift(0.35)).toBeCloseTo(0.5, 9)
    expect(stampLift(0.6)).toBe(1)
    expect(stampLift(0.9)).toBe(1)
    expect(stampLift(0.92)).toBe(1)
    expect(stampLift(0.999)).toBeCloseTo(0, 1)
    for (let u = 0; u < 1; u += 0.01) expect(stampLift(u)).toBeGreaterThanOrEqual(0)
  })

  it('lands the heads two eighths apart (2 + 2 + 3), all held up till the shift reaches the stamp', () => {
    const out = new Float32Array(3)
    stampLifts(-1, meter.beats, out)
    expect([...out]).toEqual([1, 1, 1])
    // Head k's bar starts (it drops onto the ore) 2k eighths into the stamp's bar
    for (let head = 0; head < 3; head++) {
      expect(headPhase(2 + (head * 2) / 7 + 0.001, head, 7)).toBeCloseTo(0.001, 9)
      expect(headPhase(2 + (head * 2) / 7 - 0.001, head, 7)).toBeCloseTo(0.999, 9)
    }
    stampLifts(3, meter.beats, out)
    expect(out[0]).toBe(0)
  })

  it('spaces the carts evenly round the loop, each heading along it', () => {
    expect(cartAngle(0.3, 1) - cartAngle(0.3, 0)).toBeCloseTo(Math.PI, 9)
    const out = new Float32Array(8)
    for (let a = 0; a < Math.PI * 2; a += 0.37) {
      cartPlaces(a, out)
      const [x, z, c, s] = out
      expect(((x - CART_LOOP.x) / CART_LOOP.rx) ** 2 + ((z - CART_LOOP.z) / CART_LOOP.rz) ** 2).toBeCloseTo(1, 5)
      expect(c * c + s * s).toBeCloseTo(1, 5)
      // A cart's +z (its nose) turned by its yaw lies along the ellipse's tangent
      const yaw = cartYaw(a)
      const tangent = [-CART_LOOP.rx * Math.sin(a), CART_LOOP.rz * Math.cos(a)]
      expect(Math.sin(yaw) * tangent[1] - Math.cos(yaw) * tangent[0]).toBeCloseTo(0, 3)
    }
  })

  it("pounds once a bar on one clock, never on the frame its clock switches, and carries on from the score's bar", () => {
    const c: StampClock = { source: STAMP_CLOCK.none, offset: 0, bars: 0, bar: -1 }
    expect(tickStampClock(c, STAMP_CLOCK.score, 4.9, false)).toBe(false)
    expect(c.bar).toBe(-1)
    expect(tickStampClock(c, STAMP_CLOCK.score, 4.95, true)).toBe(false)
    expect(tickStampClock(c, STAMP_CLOCK.score, 5.02, true)).toBe(true)
    expect(tickStampClock(c, STAMP_CLOCK.score, 5.5, true)).toBe(false)
    // The score drops out (a pause, the boss's crossfade): the game's clock is elsewhere, but the stamp carries on
    expect(tickStampClock(c, STAMP_CLOCK.game, 31.2, true)).toBe(false)
    expect(c.bars).toBeCloseTo(5.5, 9)
    expect(tickStampClock(c, STAMP_CLOCK.game, 31.6, true)).toBe(false)
    expect(tickStampClock(c, STAMP_CLOCK.game, 31.75, true)).toBe(true)
    expect(c.bars).toBeCloseTo(6.05, 9)
    // The score comes back on another bar: snap to it, silently
    expect(tickStampClock(c, STAMP_CLOCK.score, 90.4, true)).toBe(false)
    expect(c.bars).toBe(90.4)
    expect(tickStampClock(c, STAMP_CLOCK.score, 91.01, true)).toBe(true)
  })
})
