import { describe, expect, it } from 'vitest'
import { PICK, RACE, newRaceState, pickSwing, raceStep, raceTarget } from './minerRace.hot'

const FROM = 1000
const TO = 1900

/** A race at a steady car speed from `start`: the cart's lead over the car each step, and the share of the rail where it went. */
function run(slot: number, speed = 250, start = 700, dt = 1 / 60) {
  const state = newRaceState()
  const leads: { u: number; lead: number }[] = []
  for (let sCar = start; sCar < TO + 400; sCar += speed * dt) {
    if (!raceStep(state, sCar, FROM, TO, slot, dt)) return { leads, goneAt: (sCar - FROM) / (TO - FROM), state }
    leads.push({ u: (sCar - FROM) / (TO - FROM), lead: state.s - sCar })
  }
  return { leads, goneAt: Infinity, state }
}

describe('skeleton miner race (#1339)', () => {
  it('waits at the rail start, its wave one behind another, until the car comes up', () => {
    expect([0, 1, 2].map((k) => raceTarget(0, FROM, TO, k))).toEqual([FROM, FROM + RACE.gap, FROM + 2 * RACE.gap])
    expect(raceTarget(0, FROM, TO, 3)).toBe(FROM)
  })

  it('keeps pace a little ahead of the car, then drops back and is gone once behind it, never off its rail', () => {
    for (const slot of [0, 1, 2]) {
      const { leads, goneAt, state } = run(slot)
      const held = leads.filter((l) => l.u > 0.2 && l.u < RACE.hold)
      expect(Math.min(...held.map((l) => l.lead))).toBeGreaterThan(RACE.ahead * 0.6)
      expect(Math.max(...held.map((l) => l.lead))).toBeLessThan(RACE.ahead + slot * RACE.gap + 15)
      expect(goneAt).toBeGreaterThan(0.65)
      expect(goneAt).toBeLessThan(1.3)
      expect(state.s).toBeGreaterThanOrEqual(FROM)
      expect(state.s).toBeLessThanOrEqual(TO)
    }
  })

  it('gathers speed smoothly: no step moves it more than the car could at twice its speed', () => {
    const speed = 350
    const state = newRaceState()
    let last = Number.NaN
    let worst = 0
    for (let sCar = 600; sCar < 1500; sCar += speed / 60) {
      raceStep(state, sCar, FROM, TO, 0, 1 / 60)
      if (!Number.isNaN(last)) worst = Math.max(worst, Math.abs(state.s - last))
      last = state.s
    }
    expect(worst).toBeLessThan((2 * speed) / 60)
  })

  it('raises the pick (the tell), swings it at the car, then lowers it', () => {
    expect(pickSwing(0, 0)).toBeCloseTo(PICK.rest)
    expect(pickSwing(PICK.raise[1] + 0.05, 0)).toBeCloseTo(PICK.up)
    expect(pickSwing(PICK.swing[1], 0)).toBeCloseTo(PICK.down)
    expect(pickSwing(PICK.lower, 0)).toBeCloseTo(PICK.rest)
  })
})
