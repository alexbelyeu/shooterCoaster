import { describe, expect, it } from 'vitest'
import { shippedLevel } from '@/levels/shippedLevels'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE } from '@/track/ridePhysics.hot'
import { GUARDIAN_BANKS, GUARDIAN_SITE } from '@/levels/environments/biomes/jungle/config'
import { GUARDIAN_BODY } from './bossBodies'
import { TEMPLE_GUARDIAN } from './bossSpecs'
import { guardianThroat } from './guardianThroat'
import {
  GUARDIAN_BREAK_POINTS, GUARDIAN_DEFEAT_BURSTS, GUARDIAN_DIVE, GUARDIAN_DUST_ALONG, GUARDIAN_NIGHT, GUARDIAN_RISE, GUARDIAN_SCALE, GUARDIAN_SLAM, GUARDIAN_STANCES, GUARDIAN_THROAT_BREAK_POINTS, GUARDIAN_THROAT_DUST_ALONG, GUARDIAN_WADE, GUARDIAN_WIDE_SINK,
  HEART_AT, bankX, bankZ, burnsTrue, crumbleSink, falseGlow, footfallBetween, guardianShut, jawAngle, nextStance, riseOffset, slamClock, slamMomentBetween, slamRaise,
} from './guardianMotion.hot'

describe('temple guardian motion', () => {
  it('tears out of the ground, its glyphs shut until its chest is clear and as its fists come down', () => {
    expect(riseOffset(0)).toBeLessThan(-GUARDIAN_RISE.depth * 0.95)
    expect(riseOffset(GUARDIAN_RISE.riseS)).toBe(0)
    expect(guardianShut(0.45)).toBe(true)
    expect(guardianShut(GUARDIAN_RISE.riseS)).toBe(false)
    const slam = GUARDIAN_SLAM.first + GUARDIAN_SLAM.period
    expect(guardianShut(slam + GUARDIAN_SLAM.shutS - 0.01)).toBe(false)
    expect(guardianShut(slam + GUARDIAN_SLAM.raiseS)).toBe(true)
    expect(guardianShut(slam + GUARDIAN_SLAM.impactS + 0.01)).toBe(false)
    // A slow player is never without him for 0.8 s (#3278).
    expect(GUARDIAN_RISE.riseS * GUARDIAN_RISE.openAt).toBeLessThan(0.6)
    expect(GUARDIAN_SLAM.impactS - GUARDIAN_SLAM.shutS).toBeLessThan(0.5)
  })

  it('raises its fists, smashes them into the ground once a slam, and is at rest between', () => {
    const t0 = GUARDIAN_SLAM.first
    expect(slamRaise(t0 + GUARDIAN_SLAM.raiseS)).toBeCloseTo(1)
    expect(slamRaise(t0 + GUARDIAN_SLAM.impactS)).toBeLessThan(0)
    expect(slamRaise(t0 + GUARDIAN_SLAM.openS + 0.5)).toBe(0)
    let impacts = 0
    for (let t = 0; t < t0 + 3 * GUARDIAN_SLAM.period; t += 1 / 60) if (slamMomentBetween(t, t + 1 / 60, GUARDIAN_SLAM.impactS)) impacts++
    expect(impacts).toBe(3)
    expect(crumbleSink(-1)).toBeCloseTo(0)
    expect(crumbleSink(10)).toBeLessThan(-500)
  })

  it("has level 8's clearing dead ahead of its finale straight, its heart the last to break", () => {
    const level = shippedLevel('level8')
    expect(level.boss?.type).toBe('templeGuardian')
    const curve = createTrackCurve(level.track)
    const table = buildArcTable(curve)
    const profile = rideProfile(table, rideModel(level.track, table), 60)
    const at = level.boss!.at
    let worst = 0
    for (let s = at + 2; s <= at + 16; s++) {
      const t = tAtDistance(table, profile[s * PROFILE_RATE])
      const p = curve.getPointAt(t)
      const f = curve.getTangentAt(t)
      const dx = GUARDIAN_SITE.x - p.x
      const dz = GUARDIAN_SITE.z - p.z
      worst = Math.max(worst, Math.abs(Math.atan2(dx * f.z - dz * f.x, dx * f.x + dz * f.z)))
    }
    expect(worst, 'its bearing off the rider\'s heading through the fight (rad)').toBeLessThan(0.25)
    expect(TEMPLE_GUARDIAN.weakPoints.map((w) => w.phase)).toEqual([0, 0, 1, 1, 2])
    expect(TEMPLE_GUARDIAN.weakPoints[HEART_AT].id).toBe('heart')
  })
})

describe('his glyphs by night (#2952)', () => {
  const { beatS, deal } = GUARDIAN_NIGHT

  it('burns one of each pair true at any time, both pairs by the same side', () => {
    for (let age = 0; age < 20; age += 0.05) {
      expect(burnsTrue(0, age)).not.toBe(burnsTrue(1, age))
      expect(burnsTrue(2, age)).toBe(burnsTrue(0, age))
    }
  })

  it('deals each side as often, and not simply in turn', () => {
    const changes = deal.map((side, k) => side !== deal[(k + 1) % deal.length])
    expect(deal.filter((side) => side === 0).length).toBe(deal.length / 2)
    expect(changes).toContain(false)
    expect(burnsTrue(0, 0.1)).toBe(true)
    expect(burnsTrue(0, beatS + 0.1)).toBe(false)
  })

  it('gutters the false one without going dark or past full', () => {
    for (let age = 0; age < 5; age += 0.01) {
      expect(falseGlow(age)).toBeGreaterThanOrEqual(0)
      expect(falseGlow(age)).toBeLessThanOrEqual(1)
    }
  })
})

describe('the Temple Guardian wades across the rails (#2507)', () => {
  const level = shippedLevel('level8')
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const { heartS, pose } = guardianThroat(table)!
  const early = heartS - GUARDIAN_DIVE.lateAhead - 1

  it('crosses as its chest breaks, comes back nearer as an eye does, then lunges for the rails once both have', () => {
    expect(nextStance('first', 2, 1, early, heartS)).toBe('first')
    expect(nextStance('first', 2, 2, early, heartS)).toBe('wade')
    expect(nextStance('wade', GUARDIAN_WADE.seconds, 2, early, heartS)).toBe('second')
    expect(nextStance('second', 1, 2, early, heartS)).toBe('second')
    expect(nextStance('second', 1, 3, early, heartS)).toBe('return')
    expect(nextStance('return', GUARDIAN_WADE.seconds, 3, early, heartS)).toBe('near')
    for (const stance of ['first', 'wade', 'second', 'return', 'near'] as const) expect(nextStance(stance, 0, 4, early, heartS)).toBe('dive')
  })

  it('crosses for a slow player too, once its slam on that bank is done, and lunges off the impact of its last', () => {
    for (const [stance, to] of [['first', 'wade'], ['second', 'return'], ['near', 'loom']] as const) {
      const hold = GUARDIAN_STANCES[stance].afterS!
      expect(nextStance(stance, hold - 0.01, 0, early, heartS)).toBe(stance)
      expect(nextStance(stance, hold, 0, early, heartS)).toBe(to)
      if (to !== 'loom') expect(guardianShut(slamClock(stance, hold))).toBe(false)
      let impacts = 0
      for (let t = 0; t < hold; t += 1 / 60) if (slamMomentBetween(slamClock(stance, t), slamClock(stance, t + 1 / 60), GUARDIAN_SLAM.impactS)) impacts++
      expect(impacts, stance).toBe(1)
    }
  })

  it('keeps its glyphs and jaw open as it sets off from a bank: only the first stance starts buried', () => {
    expect(guardianShut(slamClock('first', 0))).toBe(true)
    for (const stance of ['wade', 'second', 'return', 'near', 'dive', 'loom'] as const) {
      expect(guardianShut(slamClock(stance, 0)), stance).toBe(false)
      expect(jawAngle(slamClock(stance, 0)), stance).toBeGreaterThan(0.2)
    }
  })

  it('lands each stride once, the last as it arrives, and none as it sets off', () => {
    expect(footfallBetween(-1 / 60, 0)).toBe(false)
    let steps = 0
    for (let t = 0; t < GUARDIAN_WADE.seconds; t += 1 / 60) if (footfallBetween(t, t + 1 / 60)) steps++
    expect(steps).toBe(GUARDIAN_WADE.strides)
  })

  it('looms over the rails further back for a slow player, once the car is too near to lie down before it at the latest, and crashes down as its eyes break or half way (#3096)', () => {
    for (const stance of ['first', 'second', 'near'] as const) for (const broken of [0, 3, 4]) expect(nextStance(stance, 1, broken, early + 1, heartS)).toBe('loom')
    for (const [stance, to] of [['loom', 'loomed'], ['loomed', 'recoiled'], ['recoiled', 'recoiled']] as const) {
      expect(nextStance(stance, GUARDIAN_STANCES[stance].afterS ?? 60, 3, early + 1, heartS)).toBe(to)
      expect(nextStance(stance, 0, 3, early, heartS)).toBe(stance)
    }
    expect(nextStance('loom', 0, HEART_AT, early, heartS)).toBe('loom')
    expect(nextStance('loomed', 0, HEART_AT, early, heartS)).toBe('recoiled')
  })

  it('looms on with a chest glyph unbroken, which crashing down would bury, and crashes down once that breaks (#3114)', () => {
    const late = GUARDIAN_STANCES.loomed.afterS! + 5
    for (const broken of [0, 1]) expect(nextStance('loomed', late, broken, heartS, heartS)).toBe('loomed')
    expect(nextStance('loomed', late, 2, heartS, heartS)).toBe('recoiled')
  })

  it('stands clear of every rail ridden before it backs off, on every bank and screen', () => {
    for (const [name, bank] of Object.entries(GUARDIAN_BANKS)) {
      for (const narrow of [false, true]) {
        const z = bankZ(bank, pose.z, narrow)
        let nearest = Infinity
        for (let i = 0; table.s[i] <= early; i++) nearest = Math.min(nearest, Math.hypot(table.x[i] - bankX(bank, Infinity, narrow), table.z[i] - z))
        expect(nearest, `${name}, ${narrow ? 'phone' : 'desktop'}`).toBeGreaterThan(200 * GUARDIAN_SCALE)
      }
    }
  })

  it('gives ground to a near car, right up to where it backs off', () => {
    const carX = curve.getPointAt(tAtDistance(table, early)).x
    for (const bank of Object.values(GUARDIAN_BANKS)) {
      expect(bankX(bank, bank.x + GUARDIAN_WADE.keepAway + 1, false)).toBe(bank.x)
      expect(bankX(bank, bank.narrowX + GUARDIAN_WADE.keepAway + 1, true)).toBe(bank.narrowX)
      for (const narrow of [false, true]) expect(bankX(bank, carX, narrow)).toBeCloseTo(carX - GUARDIAN_WADE.keepAway)
    }
  })

  it('sinks on a wide view with his chest glyphs still clear of the ground (#3144)', () => {
    const chest = TEMPLE_GUARDIAN.weakPoints[0]
    expect(GUARDIAN_WIDE_SINK).toBeLessThan((GUARDIAN_BODY.chestGlyph[1] - chest.radius) * GUARDIAN_SCALE)
  })

  it('changes sides of the rails, on a phone too, its eyes low enough in the view once sunk', () => {
    const { first, second, near } = GUARDIAN_BANKS
    for (const width of ['side', 'narrow'] as const) {
      expect(Math.sign(first[width])).toBe(-Math.sign(second[width]))
      expect(Math.sign(near[width])).toBe(-Math.sign(second[width]))
    }
    // A side of it not seen yet on each (#2857), and never so far round that its nose hides an eye.
    expect(Math.sign(near.turn)).toBe(-Math.sign(second.turn))
    for (const { turn } of [second, near]) expect(Math.abs(turn)).toBeLessThanOrEqual(0.45)
    // As near as it lets the car come, from the last of the straight it stands on.
    const p = curve.getPointAt(tAtDistance(table, early))
    const eyeY = near.y + GUARDIAN_BODY.eye[1] * GUARDIAN_SCALE
    expect(Math.atan2(eyeY - p.y, GUARDIAN_WADE.keepAway - GUARDIAN_BODY.eye[2])).toBeLessThan(0.45)
    expect(Math.abs(p.z - pose.z)).toBeLessThan(1)
  })
})

describe("the Temple Guardian's defeat", () => {
  it('bursts as many times head down as standing: the effects pool counts one of them (`GUARDIAN_DEFEAT_BURSTS`)', () => {
    expect(GUARDIAN_THROAT_BREAK_POINTS.length + GUARDIAN_THROAT_DUST_ALONG.length).toBe(GUARDIAN_DEFEAT_BURSTS)
    expect(GUARDIAN_BREAK_POINTS.length + GUARDIAN_DUST_ALONG.length).toBe(GUARDIAN_DEFEAT_BURSTS)
  })
})
