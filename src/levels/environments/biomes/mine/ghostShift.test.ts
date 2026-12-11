import { describe, expect, it } from 'vitest'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { rideModel } from '@/track/ridePhysics'
import { planDistance, planTimeAt } from '@/track/rideV2.hot'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { shippedLevel } from '@/levels/shippedLevels'
import { ENTRY_SECONDS_MAX } from '@/entities/spawning/spawnPlacement'
import { CART_LOOP, ORE_STAMP, hallFloor, lakeDepthShare } from './config'
import { GHOST_SHIFT, catchArc, machineStart, shiftGhosts, shiftLanterns } from './ghostShift'
import { shiftBell } from './mineLayout'
import { STORYBOARD } from './mineTrack'

describe("level 10's Ghost Shift (#1411)", () => {
  const level = shippedLevel('level10')
  const table = buildArcTable(createTrackCurve(level.track))
  const plan = rideModel(level.track, table).plan!
  const bell = shiftBell(table)
  const lanterns = shiftLanterns(table, bell)
  const second = (s: number) => planTimeAt(plan, s)
  /** Nearest distance in plan from (x, z) to the rails. */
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
    // Every lantern stands in the cavern, beside the rails on its post, before the geode straight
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
    // The wave is out (with its entry) by the time the first lantern catches, give or take the spawner's LATE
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
