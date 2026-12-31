import { describe, expect, it } from 'vitest'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel } from '@/track/ridePhysics'
import { LOWER_SPEED } from '@/entities/enemies/climbRoute'
import { climbableWalls } from '@/entities/spawning/enemyPlacement'
import { shippedLevel } from '@/levels/shippedLevels'
import { GYM_LEVEL_TRACK, GYM_LEVEL_WALLS } from './gymLevel'
import { ALARM_AT, ALARM_LIGHTS, BEACON_HZ, fireAlarm, newAlarmState } from './fireAlarm.hot'

const at = (t: number) => fireAlarm(t, newAlarmState())

describe('the fire alarm (#1392)', () => {
  it('sounds as the car stops on the Shield for the auto-belay drop', () => {
    const table = buildArcTable(createTrackCurve(GYM_LEVEL_TRACK))
    const drop = GYM_LEVEL_TRACK.mechanics!.find((m) => m.kind === 'dropTrack')!
    const stop = rideModel(GYM_LEVEL_TRACK, table).plan!.stops.find((s) => Math.abs(s.distance - drop.from * table.length) < 1)!
    expect(Math.abs(stop.start - ALARM_AT)).toBeLessThanOrEqual(0.5)
  })

  it("has every climber off the walls before Medusa comes, so none is behind the encore's prizes (#2695)", () => {
    const tallest = Math.max(...climbableWalls(GYM_LEVEL_WALLS).map((w) => w.height))
    const { boss, enemies } = shippedLevel('level6')
    expect(ALARM_AT + tallest / LOWER_SPEED).toBeLessThan(boss!.at)
    for (const w of enemies.filter((wave) => wave.bystanders)) expect(w.spawnDelay, w.waveLabel).toBeLessThan(ALARM_AT)
  })

  it('gathers smoke under the trusses from the start, thickest by the wall ride', () => {
    expect(at(0).smoke).toBeGreaterThan(0.2)
    expect(at(25).smoke).toBeCloseTo(1, 2)
    expect(at(10).smoke).toBeLessThan(at(20).smoke)
  })

  it('is quiet before it sounds: house lights on, no beacon, no rain', () => {
    const s = at(ALARM_AT - 0.01)
    expect(s).toMatchObject({ alarm: 0, lights: 1, emergency: 0, beacon: 0, rain: 0 })
  })

  it('then holds to the end: fittings at 60 %, the emergency lamps full, the sprinklers on as the car falls, the smoke thinned by them', () => {
    expect(at(ALARM_AT + 0.55).rain).toBe(0)
    let lowestRain = 1
    for (let t = ALARM_AT + 2.2; t <= 70; t += 0.25) lowestRain = Math.min(lowestRain, at(t).rain)
    expect(lowestRain).toBe(1)
    const late = at(60)
    expect(late.lights).toBeCloseTo(ALARM_LIGHTS, 5)
    expect(late.emergency).toBe(1)
    expect(late.smoke).toBeLessThan(at(ALARM_AT).smoke)
    expect(late.signs).toBe(1)
  })

  it('rolls the shutters down over the high windows for the seconds the car faces them, and leaves them up for the Medusa (#3150)', () => {
    expect(at(ALARM_AT).shutters).toBe(0)
    for (let t = ALARM_AT + 1; t <= ALARM_AT + 4; t += 0.1) expect(at(t).shutters).toBeCloseTo(1, 5)
    expect(at(shippedLevel('level6').boss!.at).shutters).toBe(0)
  })

  it("brings the later engines' headlights twice in the Medusa's fight, clear of the shutters, dark for a few seconds between (#3167, #3241)", () => {
    expect(at(ALARM_AT + 2).roofBeam).toBe(0)
    expect(at(shippedLevel('level6').boss!.at).roofBeam).toBe(0)
    for (const lit of [42.5, 50.5]) expect(at(lit)).toMatchObject({ roofBeam: 1, shutters: 0 })
    for (const dark of [45, 48.5, 53]) expect(at(dark).roofBeam).toBe(0)
  })

  it('pulses the beacons slowly from dark, never a flash', () => {
    expect(BEACON_HZ).toBeLessThanOrEqual(1)
    expect(at(ALARM_AT).beacon).toBe(0)
    // The biggest change in any 1/60 s: a soft sine, never a jump
    let steepest = 0
    for (let t = ALARM_AT; t < ALARM_AT + 5; t += 1 / 60) steepest = Math.max(steepest, Math.abs(at(t + 1 / 60).beacon - at(t).beacon))
    expect(steepest).toBeLessThan(0.05)
  })
})
