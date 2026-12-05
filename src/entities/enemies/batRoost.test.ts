import { describe, expect, it } from 'vitest'
import { ROOST, asleep, createRoost, placeRoost, type Roost } from './batRoost'
import { judgeShot, lineMiss, roostPose, type RoostPose } from './batRoost.hot'
import { DRIFT_ROOST } from '@/levels/environments/biomes/mine/mineLayout'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'

const HIT = 55 * ROOST.scale * 1.25

/** A roost of bats hung along x at 400 down -z from the origin, `gap` apart. */
function hung(count = 4, gap = 30): Roost {
  const roost = createRoost(count, 0)
  roost.bats.forEach((b, i) => Object.assign(b, { x: i * gap, y: 0, z: -400 }))
  return roost
}

/** A shot from the origin at (x, y, z). */
function shoot(roost: Roost, serial: number, time: number, x: number, y: number, z: number): boolean {
  const l = Math.hypot(x, y, z)
  return judgeShot(roost, serial, time, HIT, 0, 0, 0, x / l, y / l, z / l)
}

describe('bat roosts (#1610)', () => {
  it('measures a shot line from ahead of the gun only', () => {
    expect(lineMiss(10, 0, -100, 0, 0, 0, 0, 0, -1)).toBeCloseTo(10)
    expect(lineMiss(0, 0, 100, 0, 0, 0, 0, 0, -1)).toBe(Infinity)
  })

  it('a shot near the roost wakes every bat, nearest the line first, a wake gap apart', () => {
    const roost = hung()
    expect(shoot(roost, 1, 5, 150, 0, -400)).toBe(true)
    const order = roost.bats.map((b) => Math.round((b.wakeAt - 5) / ROOST.wakeGap))
    expect(order).toEqual([3, 2, 1, 0])
    expect(roost.bats.every((b) => !asleep(b, 5 + 4 * ROOST.wakeGap))).toBe(true)
  })

  it('a shot aimed at a sleeper, or far off, wakes nobody; each shot is judged once', () => {
    const roost = hung()
    expect(shoot(roost, 1, 5, 30, 0, -400)).toBe(false)
    expect(shoot(roost, 2, 5, 400, 0, -400)).toBe(false)
    expect(shoot(roost, 3, 5, -800, 0, -100)).toBe(false)
    expect(roost.bats.every((b) => asleep(b, 9))).toBe(true)
    expect(shoot(roost, 3, 5, 150, 0, -400)).toBe(false)
  })

  it('a sleeper killed before its shot is judged still counts as that shot\'s target, a while after it does not', () => {
    const roost = hung(4, 60)
    roost.bats[0].diedAt = 5
    expect(shoot(roost, 1, 5.1, 0, 0, -400)).toBe(false)
    expect(shoot(roost, 2, 5 + ROOST.recent + 0.1, 0, 0, -400)).toBe(true)
    expect(roost.bats[0].wakeAt).toBe(-1)
  })

  it('only the roost the shot passes near wakes', () => {
    const near = hung()
    const far = createRoost(2, 0)
    far.bats.forEach((b, i) => Object.assign(b, { x: 900 + i * 30, y: 0, z: -400 }))
    expect([shoot(near, 1, 5, -120, 0, -400), shoot(far, 1, 5, -120, 0, -400)]).toEqual([true, false])
  })

  it('hangs level 10\'s roosts under the drift\'s caps ahead of the rider, one to a set, each wakes, drops and swarms past the car', () => {
    const level = getLevelConfig('level10')!
    const table = buildArcTable(createTrackCurve(shippedLevel('level10').track))
    const sets = DRIFT_ROOST.sets(table)
    expect(sets.length).toBeGreaterThan(6)
    const rider = sets[1]
    const spots = placeRoost(DRIFT_ROOST, sets, table, rider, 6)
    const first = sets.findIndex((i) => table.s[i] >= table.s[rider] + ROOST.ahead)
    for (let k = 0; k < 6; k++) {
      const i = sets[first + k]
      expect(Math.hypot(spots[k].x - table.x[i], spots[k].z - table.z[i])).toBeCloseTo(DRIFT_ROOST.side)
      expect(spots[k].y + ROOST.feet * ROOST.scale - table.y[i]).toBeCloseTo(DRIFT_ROOST.under)
    }
    expect(level.enemies.filter((w) => w.roost).map((w) => [w.type, w.count])).toEqual([['bat', 6], ['bat', 6]])

    const roost = createRoost(1, 0)
    const bat = roost.bats[0]
    bat.wakeAt = 10
    // A camera at the origin looking down -z, the bat hung 400 ahead.
    const cam = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    const pose: RoostPose = { x: 0, y: 0, z: 0, fold: 0, flip: 0 }
    expect(roostPose(pose, bat, 9, 0, 50, -400, cam)).toMatchObject({ y: 50, fold: 1, flip: 1 })
    roostPose(pose, bat, 10 + ROOST.unfold / 2, 0, 50, -400, cam)
    expect(pose.y).toBeCloseTo(50 - ROOST.drop / 2)
    expect(pose.fold).toBeCloseTo(0.5)
    roostPose(pose, bat, 10 + ROOST.unfold, 0, 50, -400, cam)
    expect([pose.y, pose.z, pose.fold].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([50 - ROOST.drop, -400, 0])
    roostPose(pose, bat, 10 + ROOST.unfold + ROOST.swarmSeconds + 0.01, 0, 50, -400, cam)
    expect(pose.z).toBeCloseTo(ROOST.pass)
    expect(Math.hypot(pose.x, pose.y)).toBeCloseTo(Math.hypot(ROOST.swirl * Math.cos(bat.phase + ROOST.spin), ROOST.swirl * 0.55 * Math.sin(bat.phase + ROOST.spin)))
    // Left behind where it passed the car.
    cam[14] = -1000
    expect(roostPose(pose, bat, 30, 0, 50, -400, cam).z).toBeCloseTo(ROOST.pass)
  })
})
