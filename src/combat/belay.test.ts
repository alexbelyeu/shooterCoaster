import { describe, expect, it } from 'vitest'
import { BELAY, approachProgress, arrivalSeconds, belayMaxBonus, inDanger, lostSight, mayClaim, pickClimber, type BelayCandidate } from './belay'
import { getLevelConfig } from '@/levels/LevelRegistry'

const WALL_A = { name: 'Alaska' }
const WALL_B = { name: 'Starr' }
const climber = (x: number, wall: unknown, free = true, inView = true): BelayCandidate => ({ x, y: 50, z: 0, wall, free, inView })

describe('belay duty (#1391): which climber a pest goes for', () => {
  const climbers = [climber(0, WALL_A), climber(90, WALL_A), climber(180, WALL_A), climber(100, WALL_B)]

  it('a pest on a wall picks the nearest free climber on that wall, even with a nearer one on another', () => {
    expect(pickClimber({ x: 120, y: 50, z: 0 }, WALL_A, climbers)).toBe(1)
    expect(pickClimber({ x: 100, y: 50, z: 0 }, WALL_B, climbers)).toBe(3)
  })

  it('with none on its own wall (a perch), it goes for the nearest in reach on another', () => {
    expect(pickClimber({ x: 170, y: 50, z: 40 }, 'perch', climbers)).toBe(2)
    expect(pickClimber({ x: 120, y: 50, z: 0 }, 'perch', climbers)).toBe(3)
    expect(pickClimber({ x: 180 + BELAY.reach + 1, y: 50, z: 0 }, 'perch', climbers)).toBe(-1)
  })

  it('never picks a climber off the rider\'s screen', () => {
    expect(pickClimber({ x: 120, y: 50, z: 0 }, WALL_A, [climber(90, WALL_A, true, false), climber(180, WALL_A)])).toBe(1)
    expect(pickClimber({ x: 120, y: 50, z: 0 }, WALL_A, [climber(90, WALL_A, true, false)])).toBe(-1)
  })

  it('skips climbers who are hunted, saved or whipped, and any out of reach', () => {
    const taken = [climber(0, WALL_A), climber(90, WALL_A, false), climber(180, WALL_A)]
    expect(pickClimber({ x: 40, y: 50, z: 0 }, WALL_A, taken)).toBe(0)
    expect(pickClimber({ x: 180 + BELAY.reach + 1, y: 50, z: 0 }, WALL_A, taken)).toBe(-1)
    expect(pickClimber({ x: 180 + BELAY.reach - 1, y: 50, z: 0 }, WALL_A, taken)).toBe(2)
  })

  it('a pest on the floor measures across the floor to any climber, whatever their height', () => {
    expect(pickClimber({ x: 99, y: 0, z: 30 }, null, climbers)).toBe(3)
    expect(pickClimber({ x: 0, y: -400, z: BELAY.floorReach - 1 }, null, [climber(0, WALL_A)])).toBe(0)
    expect(pickClimber({ x: 0, y: 0, z: BELAY.floorReach + 1 }, null, [climber(0, WALL_A)])).toBe(-1)
  })
})

describe('belay duty: when a pest may claim', () => {
  it('claims on any frame in its first `claimWindowS`, then never', () => {
    expect(mayClaim(10, 10, NaN, false)).toBe(true)
    expect(mayClaim(10, 10, 10, false)).toBe(true)
    expect(mayClaim(10, 10 + BELAY.claimWindowS, 11, false)).toBe(true)
    expect(mayClaim(10, 10.1 + BELAY.claimWindowS, 11, false)).toBe(false)
  })

  it('while a test steps the level, only on the frame that moved time on, however many it holds (#2865)', () => {
    expect(mayClaim(10, 10, NaN, true)).toBe(false)
    expect(mayClaim(10, 10, 10, true)).toBe(false)
    expect(mayClaim(10, 10.5, 10, true)).toBe(true)
    expect(mayClaim(10, 12, 11.5, true)).toBe(false)
  })
})

describe('belay duty: the approach', () => {
  it('arrives in 2.5–4 s, longer from further, so it can be shot on the way', () => {
    expect(arrivalSeconds(0, true)).toBe(2.5)
    expect(arrivalSeconds(BELAY.reach, true)).toBe(4)
    expect(arrivalSeconds(BELAY.floorReach, false)).toBe(4)
    expect(arrivalSeconds(10 * BELAY.floorReach, false)).toBe(4)
    expect(arrivalSeconds(BELAY.reach / 2, true)).toBeGreaterThan(arrivalSeconds(BELAY.reach / 4, true))
  })

  it('sets off from where it landed, gets there at the arrival time and never backs off', () => {
    expect(approachProgress(0, 3)).toBe(0)
    expect(approachProgress(3, 3)).toBe(1)
    expect(approachProgress(9, 3)).toBe(1)
    let monotone = true
    for (let t = 0.1, last = 0; t <= 3; t += 0.1) {
      const k = approachProgress(t, 3)
      if (k < last) monotone = false
      last = k
    }
    expect(monotone).toBe(true)
  })
})

describe('belay duty: the outcome', () => {
  it('a hunt whose climber has been off screen past `lostS` is given up: no whipper out of sight', () => {
    expect(lostSight(10, 10 + BELAY.lostS)).toBe(false)
    expect(lostSight(10, 10 + BELAY.lostS + 0.01)).toBe(true)
  })

  it('the chevron blinks within the danger radius', () => {
    expect(inDanger(BELAY.dangerRadius)).toBe(true)
    expect(inDanger(BELAY.dangerRadius + 1)).toBe(false)
  })

  it("level 6's maxScore holds every climber saved once", () => {
    expect(belayMaxBonus(getLevelConfig('level6')!.enemies)).toBe(13 * BELAY.saveBonus)
  })
})
