import { describe, expect, it } from 'vitest'
import { DRONE_FLEE } from '@/entities/enemies/slipAway.hot'
import { createRng } from '@/utils/rng'
import { SPOTTER, blindAge, bossFell, createSquad, lampSeeking, noteSeen, spotterDown, squadFlee, squadSweep, watch, type Squad } from './surveillance'
import { BEAM, BLIND_DRIFT, aimBeam, beamOnCar, blindDrift, sweepYaw } from './surveillance.hot'

const v = () => ({ x: 0, y: 0, z: 0 })
const squad = (over: Partial<Squad> = {}): Squad => ({ ...createSquad(createRng(7)), ...over })

/** Looks every `step` s from `from` until the spotter calls the car; the second it does, or -1. */
function firstCall(s: Squad, from: number, step: number, until = 30): number {
  for (let t = from; t <= until; t += step) if (watch(s, t, false)) return t
  return -1
}

describe('surveillance (#1404, Spotted!)', () => {
  it('seeds the sweep from the run, the same squad for the same seed', () => {
    expect(createSquad(createRng(3))).toEqual(createSquad(createRng(3)))
    expect(createSquad(createRng(3))).not.toEqual(createSquad(createRng(4)))
    const s = createSquad(createRng(3))
    expect(s.state).toBe('hunting')
    expect(s.amp).toBeGreaterThan(BEAM.halfAngle * 3)
  })

  it("the lamp seeks the car only until it has called it, or the squad is blind or gone", () => {
    expect((['hunting', 'spotted', 'blind', 'fled'] as const).map((state) => lampSeeking(squad({ state })))).toEqual([true, false, false, false])
  })

  it('sweeps either side of the car, `amp` each way once a period, and locks on once it has called', () => {
    const s = squad({ amp: 0.5, period: 4, phase: 0 })
    expect(squadSweep(s, 1)).toBeCloseTo(0.5)
    expect(squadSweep(s, 3)).toBeCloseTo(-0.5)
    expect(squadSweep(s, 5)).toBeCloseTo(sweepYaw(0.5, 4, 0, 1))
    s.state = 'spotted'
    expect(squadSweep(s, 1)).toBe(0)
  })

  it('aims the beam at the car at yaw 0 and off it by the yaw; the car is on the beam only inside its cone and length', () => {
    const lamp = { x: 0, y: 300, z: 0 }
    const car = { x: 400, y: 100, z: 600 }
    const dir = aimBeam(lamp, car, 0, v())
    expect(Math.hypot(dir.x, dir.y, dir.z)).toBeCloseTo(1)
    expect(beamOnCar(lamp, dir, car)).toBe(true)
    expect(beamOnCar(lamp, aimBeam(lamp, car, BEAM.halfAngle * 0.8, v()), car)).toBe(true)
    expect(beamOnCar(lamp, aimBeam(lamp, car, BEAM.halfAngle * 1.3, v()), car)).toBe(false)
    expect(beamOnCar(lamp, aimBeam(lamp, car, -0.5, v()), car)).toBe(false)
    const far = { x: 0, y: 300, z: BEAM.length + 10 }
    expect(beamOnCar(lamp, aimBeam(lamp, far, 0, v()), far)).toBe(false)
  })

  it('pitches the beam up over the rooftops as it sweeps away from the car, down onto it as it crosses', () => {
    const lamp = { x: 0, y: 60, z: 0 }
    const car = { x: 0, y: 0, z: 400 }
    const pitch = (yaw: number) => Math.asin(aimBeam(lamp, car, yaw, v()).y)
    const onCar = Math.atan2(-60, 400)
    expect(pitch(BEAM.halfAngle)).toBeCloseTo(onCar)
    expect(pitch(-BEAM.liftYaw)).toBeCloseTo(onCar + BEAM.lift)
    expect(pitch(0.6)).toBeCloseTo(onCar + BEAM.lift)
    expect(pitch(0.2)).toBeGreaterThan(onCar)
    expect(pitch(0.2)).toBeLessThan(onCar + BEAM.lift)
  })

  it('never calls the car before the rider has seen the squad, nor within the grace after', () => {
    const s = squad({ amp: 0.5, period: 4, phase: 0 })
    for (let t = 0; t < 10; t += 0.05) expect(watch(s, t, true)).toBe(false)
    noteSeen(s, 10)
    noteSeen(s, 12)
    expect(s.seenAt).toBe(10)
    expect(watch(s, 10 + SPOTTER.grace - 0.01, true)).toBe(false)
    expect(watch(s, 10 + SPOTTER.grace, true)).toBe(true)
    expect(s.state).toBe('spotted')
    expect(watch(s, 12, true)).toBe(false)
  })

  it('calls the car where the sweep crosses it, within half a period after the grace, even between long frames', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const step of [1 / 60, 0.5]) {
        const s = createSquad(createRng(seed))
        noteSeen(s, 2)
        const at = firstCall(s, 0, step)
        expect(at, `seed ${seed} step ${step}`).toBeGreaterThanOrEqual(2 + SPOTTER.grace)
        expect(at, `seed ${seed} step ${step}`).toBeLessThanOrEqual(2 + SPOTTER.grace + s.period / 2 + step)
        expect(s.changedAt).toBe(at)
      }
    }
  })

  it('flees `SPOTTER.delay` after the call, climbing as DRONE_FLEE does, then is gone (fled)', () => {
    const s = squad({ state: 'spotted', changedAt: 10 })
    expect(squadFlee(s, 10.5)).toBe(0)
    expect(squadFlee(s, 10 + SPOTTER.delay)).toBe(0)
    expect(squadFlee(s, 10 + SPOTTER.delay + DRONE_FLEE.goS / 2)).toBeCloseTo(DRONE_FLEE.distance / 4)
    expect(s.state).toBe('spotted')
    expect(squadFlee(s, 10 + SPOTTER.delay + DRONE_FLEE.goS + 1e-9)).toBe(-1)
    expect(s.state).toBe('fled')
    expect(squadFlee(s, 0)).toBe(-1)
  })

  it('goes blind when its spotter is shot while hunting, and never flees then; a spotted squad flees all the same', () => {
    const s = squad()
    noteSeen(s, 1)
    expect(spotterDown(s, 2)).toBe(true)
    expect(s.state).toBe('blind')
    expect(blindAge(s, 5)).toBe(3)
    for (let t = 2; t < 60; t += 0.25) {
      expect(watch(s, t, true)).toBe(false)
      expect(squadFlee(s, t)).toBe(0)
    }
    const called = squad({ state: 'spotted', changedAt: 4 })
    expect(spotterDown(called, 4.5)).toBe(false)
    expect(called.state).toBe('spotted')
    expect(blindAge(called, 5)).toBe(-1)
    expect(squadFlee(called, 4 + SPOTTER.delay + DRONE_FLEE.goS + 1e-9)).toBe(-1)
  })

  it('when the boss falls, a hunting or blind squad climbs out at once, keeps its state and never calls the car (#961)', () => {
    const blind = squad()
    noteSeen(blind, 1)
    spotterDown(blind, 2)
    const hunting = squad()
    noteSeen(hunting, 1)
    for (const s of [blind, hunting]) {
      const before = s.state
      bossFell(s, 10)
      bossFell(s, 12)
      expect(s.leftAt).toBe(10)
      expect(squadFlee(s, 10)).toBe(0)
      expect(squadFlee(s, 10 + DRONE_FLEE.goS / 2)).toBeGreaterThan(0)
      expect(squadFlee(s, 10 + DRONE_FLEE.goS + 1e-9)).toBe(-1)
      expect(s.state).toBe(before)
      expect(watch(s, 11, true)).toBe(false)
    }
    const called = squad({ state: 'spotted', changedAt: 9 })
    bossFell(called, 10)
    expect(called.leftAt).toBe(-1)
  })

  it('a blind drone eases off its spot sideways and down, and hangs there', () => {
    expect(blindDrift(0, 1, v())).toEqual({ x: 0, y: -0, z: 0 })
    const late = blindDrift(30, Math.PI / 2, v())
    expect(late.x).toBeCloseTo(BLIND_DRIFT.reach)
    expect(late.y).toBeCloseTo(-BLIND_DRIFT.sink)
    expect(late.z).toBeCloseTo(0)
    expect(blindDrift(BLIND_DRIFT.seconds, 0, v()).z).toBeGreaterThan(BLIND_DRIFT.reach * 0.9)
  })
})
