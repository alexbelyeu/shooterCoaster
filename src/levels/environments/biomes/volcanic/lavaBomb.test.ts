import { describe, expect, it } from 'vitest'
import type { Point3 } from '@/entities/bosses/bossProjectile.hot'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { AIRBURST, airburstBonus } from '@/levels/scoring'
import { shippedLevel } from '@/levels/shippedLevels'
import { buildArcTable } from '@/track/arcLength'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { riddenAt } from '@/track/ridePhysics.hot'
import { RUN_SECONDS } from '@/levels/pacing'
import { createHeightFunction } from '@/utils/terrainNoise'
import { buildTrackIndex } from '../../shared/trackClearance'
import { VOLCANO, VOLCANO_SITE } from '../../volcanoGeometry'
import { VOLCANO_BASE_Y } from './infernoTrack'
import { LAVA_BOMB, aimAt, bombAt, bombLanding, craterMouth, coneSurfaceY, inBlast, landingDistance, nearestDistance } from './lavaBomb'

const level = getLevelConfig('level5')!
const track = shippedLevel('level5').track
const table = buildArcTable(createTrackCurve(track))
const index = buildTrackIndex(table)
const profile = rideProfile(table, rideModel(track, table), RUN_SECONDS)
const ground = createHeightFunction('volcanic')
const crater = craterMouth(VOLCANO_BASE_Y)
const at = level.lavaBombs!.at

/** Each of level 5's bombs as the ride keeps pace with the timer: thrown at `t`, landing beside the rails. */
const flights = at.map((t) => ({ t, to: bombLanding(table, index, landingDistance(profile, riddenAt(profile, t), t), ground, VOLCANO_BASE_Y) }))
const nearestRail = (p: Point3) => {
  let best = Infinity
  for (let i = 0; i < table.count; i++) best = Math.min(best, Math.hypot(table.x[i] - p.x, table.z[i] - p.z))
  return best
}

describe("level 5's lava bombs (#1377)", () => {
  it('throws 8–10 a run: some up the lift (4–14 s), the rest over the plain (23–36 s), none in the fight', () => {
    expect(at.length).toBeGreaterThanOrEqual(8)
    expect(at.length).toBeLessThanOrEqual(10)
    expect(at.filter((t) => t >= 4 && t <= 14).length).toBeGreaterThanOrEqual(2)
    expect(at.every((t) => (t >= 4 && t <= 14) || (t >= 23 && t <= 36))).toBe(true)
    expect(Math.max(...at) + LAVA_BOMB.flightS).toBeLessThan(level.boss!.at)
    // Whole seconds, the stored timer's, and far enough apart for the pool.
    expect(at.every((t, i) => Number.isInteger(t) && (i === 0 || t - at[i - 1] >= LAVA_BOMB.flightS / LAVA_BOMB.pool))).toBe(true)
  })

  it('climbs from the crater on a high arc, hangs at its aim, then drops to where it was thrown to', () => {
    const to = flights[0].to
    const aim = { x: to.x, y: to.y + LAVA_BOMB.hang, z: to.z }
    const p = { x: 0, y: 0, z: 0 }
    expect(bombAt(p, crater, aim, to, 0)).toEqual(crater)
    expect(crater).toEqual({ x: VOLCANO_SITE.x, y: VOLCANO_BASE_Y + VOLCANO.height, z: VOLCANO_SITE.z })
    // Thrown up out of the crater: it rises over the rim before coming down to its aim.
    expect(bombAt(p, crater, aim, to, LAVA_BOMB.rise * 0.2).y).toBeGreaterThan(crater.y + LAVA_BOMB.arc / 3)
    const near = (s: number, q: Point3) => Math.hypot(bombAt(p, crater, aim, to, s).x - q.x, p.y - q.y, p.z - q.z)
    expect(near(LAVA_BOMB.rise, aim)).toBeCloseTo(0, 6)
    expect(near(1, to)).toBeCloseTo(0, 6)
    // The hang: the last half second of the climb and the first half second of the drop are within the blast of the aim.
    const perS = 1 / LAVA_BOMB.flightS
    expect(near(LAVA_BOMB.rise - perS / 2, aim)).toBeLessThan(LAVA_BOMB.blastRadius)
    expect(near(LAVA_BOMB.rise + perS / 2, aim)).toBeLessThan(LAVA_BOMB.blastRadius)
  })

  it('aims at the centroid of the biggest knot of enemies, the nearest on a tie, and at none under `aimMin`', () => {
    const r = LAVA_BOMB.aimRadius
    const knot = (x: number, n: number) => Array.from({ length: n }, (_, i) => ({ x: x + (i % 2 ? r / 3 : -r / 3), y: 100, z: 0 }))
    const out = { x: 0, y: 0, z: 0 }
    const from = { x: 0, y: 0, z: 0 }
    expect(aimAt([...knot(1000, 3), ...knot(500, 4), { x: 3000, y: 0, z: 0 }], from, out)).toBe(4)
    expect(out.x).toBeCloseTo(500, 6)
    expect(aimAt([...knot(1000, 4), ...knot(-600, 4)], from, out)).toBe(4)
    expect(out.x).toBeCloseTo(-600, 6)
    const untouched = { x: 7, y: 7, z: 7 }
    expect(aimAt(knot(0, LAVA_BOMB.aimMin - 1), from, untouched)).toBe(LAVA_BOMB.aimMin - 1)
    expect(untouched).toEqual({ x: 7, y: 7, z: 7 })
  })

  it('lands beside the rails under its aim: the nearest track sample in the span looked at', () => {
    const d = 1500
    const i = table.s.findIndex((s) => s >= d)
    const over = { x: table.x[i], y: 0, z: table.z[i] }
    expect(nearestDistance(table, over, d - 400, d + 400)).toBe(table.s[i])
    expect(nearestDistance(table, over, d + 300, d + 400)).toBeGreaterThanOrEqual(d + 300)
  })

  it('lands ahead of the rider as it lands: `lead` along the track', () => {
    for (const { t } of flights) {
      const d = landingDistance(profile, riddenAt(profile, t), t)
      expect(d - riddenAt(profile, t + LAVA_BOMB.flightS)).toBeCloseTo(LAVA_BOMB.lead, 0)
    }
  })

  it('lands beside the rails, never on them, on the ground or the cone, never inside it', () => {
    for (const { to } of flights) {
      expect(nearestRail(to)).toBeGreaterThanOrEqual(LAVA_BOMB.clearance)
      expect(nearestRail(to)).toBeLessThan(LAVA_BOMB.side + 6 * LAVA_BOMB.clearance)
      expect(to.y).toBeCloseTo(Math.max(ground(to.x, to.z), VOLCANO_BASE_Y + coneSurfaceY(to.x, to.z)), 6)
    }
  })

  it('reads the cone: its rim at the crater, nothing off its base', () => {
    expect(coneSurfaceY(VOLCANO_SITE.x + VOLCANO.topRadius, VOLCANO_SITE.z)).toBeCloseTo(VOLCANO.height)
    expect(coneSurfaceY(VOLCANO_SITE.x + (VOLCANO.baseRadius + VOLCANO.topRadius) / 2, VOLCANO_SITE.z)).toBeCloseTo(VOLCANO.height / 2)
    expect(coneSurfaceY(VOLCANO_SITE.x, VOLCANO_SITE.z + VOLCANO.baseRadius + 10)).toBe(0)
  })

  it('blasts what is within its radius, in 3D', () => {
    const o = { x: 10, y: 20, z: 30 }
    const r = LAVA_BOMB.blastRadius
    expect(inBlast(o, { x: 10 + r, y: 20, z: 30 })).toBe(true)
    expect(inBlast(o, { x: 10, y: 20 + r + 1, z: 30 })).toBe(false)
    expect(inBlast(o, { x: 10 + r * 0.6, y: 20 + r * 0.6, z: 30 + r * 0.6 })).toBe(false)
  })

  it('pays a bonus for each kill past the first, capped', () => {
    expect(airburstBonus(0)).toBe(0)
    expect(airburstBonus(1)).toBe(0)
    expect(airburstBonus(4)).toBe(3 * AIRBURST.perExtraKill)
    expect(airburstBonus(99)).toBe(AIRBURST.maxExtraKills * AIRBURST.perExtraKill)
  })
})
