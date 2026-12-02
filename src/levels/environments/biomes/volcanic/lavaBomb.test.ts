import { describe, expect, it } from 'vitest'
import { lobAt, type Point3 } from '@/entities/bosses/bossProjectile.hot'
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
import { LAVA_BOMB, bombLanding, craterMouth, coneSurfaceY, inBlast, landingDistance } from './lavaBomb'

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

  it('leaves the crater and lands where it was thrown to, on a high arc', () => {
    const to = flights[0].to
    const p = { x: 0, y: 0, z: 0 }
    expect(lobAt(p, crater, to, 0, LAVA_BOMB.arc)).toEqual(crater)
    expect(crater).toEqual({ x: VOLCANO_SITE.x, y: VOLCANO_BASE_Y + VOLCANO.height, z: VOLCANO_SITE.z })
    lobAt(p, crater, to, 1, LAVA_BOMB.arc)
    for (const k of ['x', 'y', 'z'] as const) expect(p[k]).toBeCloseTo(to[k], 6)
    expect(lobAt(p, crater, to, 0.5, LAVA_BOMB.arc).y).toBeGreaterThan(crater.y)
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
