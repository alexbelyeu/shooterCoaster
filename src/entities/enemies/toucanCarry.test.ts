import { describe, expect, it } from 'vitest'
import type { ArcTable } from '@/track/arcLength'
import { SCORE_VALUES, computeMaxScore } from '@/levels/scoring'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { CLUTCH, CLUTCH_STAGE, clutchCount, newCarry, type Carry } from './toucanCarry'
import { CARRY, CLUTCH_MOVE, clutchStep, shootCarrier, shootClutch, steerCarrier, swarmPassed, swarmPoint } from './toucanCarry.hot'

/** A straight, level ride up +z, a sample every 10 units. */
function straight(length = 4000): ArcTable {
  const count = length / 10 + 1
  const s = Float64Array.from({ length: count }, (_, i) => i * 10)
  const zero = new Float64Array(count)
  return { count, t: s.map((v) => v / length), s, x: zero, y: zero, z: Float64Array.from(s), length }
}

const DT = 1 / 60

/** Rides the car at `speed` with a carrier starting at `bird`, until the clutch is no longer held or `seconds` run out. */
function ride(c: Carry, table: ArcTable, speed: number, bird = { x: 150, y: 120, z: 400 }, seconds = 10) {
  const pos = { ...bird }
  const clutch = { x: 0, y: 0, z: 0 }
  let sCar = 0
  let t = 0
  const path: { x: number; y: number; z: number; t: number }[] = []
  while (t < seconds && c.stage === CLUTCH_STAGE.held) {
    t += DT
    sCar += speed * DT
    steerCarrier(c, table, sCar, pos, DT)
    clutchStep(c, DT, clutch)
    path.push({ ...pos, t })
  }
  return { sCar, t, pos, clutch, path }
}

describe('a toucan carrying a spider clutch (#1612)', () => {
  it('drops it over the rails at a point the car reaches 2–3 s later, at any steady speed', () => {
    for (const speed of [40, 90, 160]) {
      const c = newCarry(1)
      const table = straight()
      const { sCar } = ride(c, table, speed)
      expect(c.stage, `${speed}`).toBe(CLUTCH_STAGE.falling)
      expect(c.drop.x).toBeCloseTo(0)
      const reach = (c.sDrop - sCar) / speed
      expect(reach, `${speed}`).toBeGreaterThanOrEqual(2)
      expect(reach, `${speed}`).toBeLessThanOrEqual(3)
    }
  })

  it('flies across the view: out to its own side of the rails, over them at the drop, and on to the far side', () => {
    const c = newCarry(-1)
    const table = straight()
    const bird = { x: 150, y: 120, z: 400 }
    ride(c, table, 90, bird)
    const startSide = Math.sign(bird.x)
    const pos = { ...c.over }
    for (let i = 0; i < 60; i++) steerCarrier(c, table, 0, pos, DT)
    expect(Math.sign(c.swing.x)).toBe(startSide)
    expect(Math.abs(c.over.x)).toBeLessThan(1e-6)
    expect(Math.sign(pos.x)).toBe(-startSide)
  })

  it('ignored, the clutch falls onto the rails and hatches its swarm, which stays on them until the car is by', () => {
    const c = newCarry(1)
    const table = straight()
    ride(c, table, 90)
    const at = { x: 0, y: 0, z: 0 }
    let move: number = CLUTCH_MOVE.target
    for (let i = 0; i < 120 && move === CLUTCH_MOVE.target; i++) move = clutchStep(c, DT, at)
    expect(move).toBe(CLUTCH_MOVE.hatched)
    expect(c.stage).toBe(CLUTCH_STAGE.hatched)
    expect(at.y).toBeCloseTo(c.drop.y + CARRY.rest)
    for (let i = 0; i < CLUTCH.swarm; i++) {
      for (const age of [0.1, 0.5, 1.3, 2.2]) {
        swarmPoint(c, i, age, at)
        expect(Math.hypot(at.x - c.drop.x, at.z - c.drop.z)).toBeLessThan(CARRY.spread + CARRY.dashReach + CARRY.stride)
      }
    }
    expect(swarmPassed(c, c.sDrop)).toBe(false)
    expect(swarmPassed(c, c.sDrop + CARRY.passed + 1)).toBe(true)
  })

  it('shot in the beak or falling, the clutch bursts and hatches nothing', () => {
    const inBeak = newCarry(1)
    shootClutch(inBeak)
    expect(clutchStep(inBeak, DT, { x: 0, y: 0, z: 0 })).toBe(CLUTCH_MOVE.gone)
    expect(inBeak.stage).toBe(CLUTCH_STAGE.burst)

    const falling = newCarry(1)
    ride(falling, straight(), 90)
    clutchStep(falling, DT, { x: 0, y: 0, z: 0 })
    shootClutch(falling)
    expect(clutchStep(falling, DT, { x: 0, y: 0, z: 0 })).toBe(CLUTCH_MOVE.gone)
    expect(falling.stage).toBe(CLUTCH_STAGE.burst)
  })

  it('its bird shot while it carries pays Dropped!, and the clutch falls away off the rails, no target, then is gone', () => {
    const c = newCarry(1)
    const table = straight()
    const pos = { x: 150, y: 120, z: 400 }
    for (let i = 0; i < 60; i++) steerCarrier(c, table, i * 1.5, pos, DT)
    expect(shootCarrier(c)).toBe(true)
    expect(c.stage).toBe(CLUTCH_STAGE.dropped)
    const at = { x: 0, y: 0, z: 0 }
    expect(clutchStep(c, DT, at)).toBe(CLUTCH_MOVE.away)
    let move: number = CLUTCH_MOVE.away
    let t = DT
    while (move === CLUTCH_MOVE.away) {
      move = clutchStep(c, DT, at)
      t += DT
    }
    expect(move).toBe(CLUTCH_MOVE.gone)
    expect(t).toBeCloseTo(CARRY.fallAway, 1)
    // It drifts further from the rails, never across them.
    expect(Math.abs(at.x)).toBeGreaterThan(Math.abs(c.left.x))
    // Shot again, or shot once it has let go, there is no Dropped! to pay.
    expect(shootCarrier(c)).toBe(false)
    const after = newCarry(1)
    ride(after, table, 90)
    expect(shootCarrier(after)).toBe(false)
  })

  it('scores no path past maxScore: the burst is the swarm’s worth, Dropped! less, and every clutch counts as burst', () => {
    expect(SCORE_VALUES.templeSpider + CLUTCH.burst).toBe(CLUTCH.swarm * SCORE_VALUES.templeSpider)
    expect(CLUTCH.dropped).toBeLessThan(CLUTCH.burst)
    expect(clutchCount({ type: 'toucan', count: 12, carriers: 2 })).toBe(2)
    expect(clutchCount({ type: 'toucan', count: 1, carriers: 2 })).toBe(1)
    expect(clutchCount({ type: 'crow', count: 12, carriers: 2 })).toBe(0)
    expect(computeMaxScore([{ type: 'toucan', count: 12, carriers: 2 }])).toBe(12 * SCORE_VALUES.toucan + 2 * CLUTCH.swarm * SCORE_VALUES.templeSpider)
    const level8 = getLevelConfig('level8')!
    expect(level8.enemies.reduce((n, w) => n + clutchCount(w), 0)).toBe(2)
  })
})
