import { describe, expect, it } from 'vitest'
import { hangRoost, roostCaps } from './roost'
import { ROOST, createRoost } from '@/entities/enemies/batRoost'
import { DRIFT_ROOST } from '@/levels/environments/biomes/mine/mineLayout'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { RIDE_PACE_SLACK } from './spawnPlacement'
import { RUN_SECONDS } from '@/levels/pacing'

describe('hanging level 10\'s bat roosts (#1610, #1636)', () => {
  const level = getLevelConfig('level10')!
  const track = shippedLevel('level10').track
  const table = buildArcTable(createTrackCurve(track))
  const sets = DRIFT_ROOST.sets(table)
  const roostWaves = level.enemies.filter((w) => w.roost)
  const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)

  it('has two roosts of six', () => {
    expect(roostWaves.map((w) => [w.type, w.count])).toEqual([['bat', 6], ['bat', 6]])
    expect(sets.length).toBeGreaterThanOrEqual(12)
  })

  it('hangs a bat under each cap ahead of the rider, either side of the rails in turn', () => {
    const roost = createRoost(6)
    const rider = sets[1]
    const spots = hangRoost(DRIFT_ROOST, roost, table, rider, [], 7)
    const first = sets.findIndex((i) => table.s[i] >= table.s[rider] + ROOST.ahead)
    expect(roost.caps).toEqual(sets.slice(first, first + 6))
    expect(roost.serial).toBe(7)
    roost.caps.forEach((i, k) => {
      expect(Math.hypot(spots[k].x - table.x[i], spots[k].z - table.z[i])).toBeCloseTo(DRIFT_ROOST.side)
      expect(spots[k].y + ROOST.feet * ROOST.scale - table.y[i]).toBeCloseTo(DRIFT_ROOST.under)
    })
    // Which side of the rails: the cross of the track's heading with the cap-to-bat line.
    const side = (k: number) => {
      const i = roost.caps[k]
      return Math.sign((table.x[i + 2] - table.x[i - 2]) * (spots[k].z - table.z[i]) - (table.z[i + 2] - table.z[i - 2]) * (spots[k].x - table.x[i]))
    }
    expect(roost.caps.map((_, k) => side(k) * side(0))).toEqual([1, -1, 1, -1, 1, -1])
  })

  it.each([1, RIDE_PACE_SLACK])('at %s of the ride\'s pace both roosts hang ahead of the car, never on a cap the other holds', (pace) => {
    const roosts = roostWaves.map((w) => createRoost(w.count))
    roostWaves.forEach((w, k) => {
      const s = riddenAt(profile, w.spawnDelay!) * pace
      const rider = table.s.findIndex((v) => v >= s)
      hangRoost(DRIFT_ROOST, roosts[k], table, rider, roosts, 0)
      for (const i of roosts[k].caps) expect(table.s[i]).toBeGreaterThan(s + ROOST.ahead / 2)
    })
    const caps = roosts.flatMap((r) => r.caps)
    expect(new Set(caps).size).toBe(caps.length)
  })

  it('keeps off taken caps, falling back on the last free ones, and shares only when too few are free', () => {
    const rider = sets[1]
    const taken = new Set(sets.slice(4, 10))
    const caps = roostCaps(sets, table, rider, 6, taken)
    expect(caps.some((i) => taken.has(i))).toBe(false)
    expect(caps).toEqual(roostCaps(sets.filter((i) => !taken.has(i)), table, rider, 6, new Set()))
    expect(roostCaps(sets, table, sets[sets.length - 1], 6, new Set(sets.slice(-6)))).toEqual(sets.slice(-12, -6))
    expect(roostCaps(sets, table, rider, 6, new Set(sets.slice(3)))).toHaveLength(6)
  })

  it('hanging a roost again keeps its own caps', () => {
    const roost = createRoost(6)
    hangRoost(DRIFT_ROOST, roost, table, sets[1], [roost], 0)
    const caps = roost.caps
    hangRoost(DRIFT_ROOST, roost, table, sets[1], [roost], 0)
    expect(roost.caps).toEqual(caps)
  })
})
