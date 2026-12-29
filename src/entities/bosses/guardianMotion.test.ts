import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { shippedLevel } from '@/levels/shippedLevels'
import { RUN_SECONDS } from '@/levels/pacing'
import { BASE_VERTICAL_FOV, MAX_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { EYE_HEIGHT, getTrackDimensions } from '@/track/trackDimensions'
import { createTrackCurve } from '@/track/curves/createTrackCurve'
import { buildArcTable } from '@/track/arcLength'
import { tAtDistance } from '@/track/arcLength.hot'
import { rideModel, rideProfile } from '@/track/ridePhysics'
import { PROFILE_RATE, riddenAt } from '@/track/ridePhysics.hot'
import { GUARDIAN_BANKS, GUARDIAN_SITE } from '@/levels/environments/biomes/jungle/config'
import { createHeightFunction, sampleTrackPath } from '@/utils/terrainNoise'
import { GUARDIAN_BODY } from './bossBodies'
import { TEMPLE_GUARDIAN } from './bossSpecs'
import { guardianThroat } from './guardianThroat'
import {
  GUARDIAN_BREAK_POINTS, GUARDIAN_DEFEAT_BURSTS, GUARDIAN_DIVE, GUARDIAN_DUST_ALONG, GUARDIAN_LEAN, GUARDIAN_NIGHT, GUARDIAN_RISE, GUARDIAN_SCALE, GUARDIAN_SLAM, GUARDIAN_STANCES, GUARDIAN_THROAT_BREAK_POINTS, GUARDIAN_THROAT_DUST_ALONG, GUARDIAN_WADE,
  HEART_AT, bankX, bankZ, burnsTrue, crumbleSink, falseGlow, footfallBetween, footing, guardianShut, heartRadius, jawAngle, nextStance, rearOffset, rearSwapped, riseOffset, slamClock, slamMomentBetween, slamRaise,
} from './guardianMotion.hot'

describe('temple guardian motion', () => {
  it('tears out of the ground, its glyphs shut until its chest is clear and through every slam', () => {
    expect(riseOffset(0)).toBeLessThan(-GUARDIAN_RISE.depth * 0.95)
    expect(riseOffset(GUARDIAN_RISE.riseS)).toBe(0)
    expect(guardianShut(0.5)).toBe(true)
    expect(guardianShut(GUARDIAN_RISE.riseS)).toBe(false)
    const slam = GUARDIAN_SLAM.first + GUARDIAN_SLAM.period
    expect(guardianShut(slam + 0.1)).toBe(true)
    expect(guardianShut(slam + GUARDIAN_SLAM.openS + 0.1)).toBe(false)
    // Open three quarters of each cycle, so the fight is mostly shootable.
    expect(GUARDIAN_SLAM.openS / GUARDIAN_SLAM.period).toBeLessThan(0.3)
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

  it("stands dead ahead of level 8's finale straight, clear of the rails", () => {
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
    let nearest = Infinity
    for (let i = 0; i <= 400; i++) {
      const p = curve.getPointAt(i / 400)
      nearest = Math.min(nearest, Math.hypot(GUARDIAN_SITE.x - p.x, GUARDIAN_SITE.z - p.z))
    }
    expect(nearest).toBeGreaterThan(400)
    expect(TEMPLE_GUARDIAN.weakPoints.map((w) => w.phase)).toEqual([0, 0, 1, 1, 2])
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

  it('crosses as its chest breaks, comes back nearer as an eye does, then lunges for the rails', () => {
    expect(nextStance('first', 2, 1, early, heartS)).toBe('first')
    expect(nextStance('first', 2, 2, early, heartS)).toBe('wade')
    expect(nextStance('wade', GUARDIAN_WADE.seconds, 2, early, heartS)).toBe('second')
    expect(nextStance('second', 1, 2, early, heartS)).toBe('second')
    expect(nextStance('second', 1, 3, early, heartS)).toBe('return')
    expect(nextStance('return', GUARDIAN_WADE.seconds, 3, early, heartS)).toBe('near')
    expect(nextStance('near', 60, 3, early, heartS)).toBe('near')
    for (const stance of ['first', 'wade', 'second', 'return', 'near'] as const) expect(nextStance(stance, 0, 4, early, heartS)).toBe('dive')
  })

  it('crosses for a slow player too, once its slam on that bank is done', () => {
    for (const [stance, to] of [['first', 'wade'], ['second', 'return']] as const) {
      const hold = GUARDIAN_STANCES[stance].afterS!
      expect(nextStance(stance, hold - 0.01, 0, early, heartS)).toBe(stance)
      expect(nextStance(stance, hold, 0, early, heartS)).toBe(to)
      expect(guardianShut(slamClock(stance, hold))).toBe(false)
      let impacts = 0
      for (let t = 0; t < hold; t += 1 / 60) if (slamMomentBetween(slamClock(stance, t), slamClock(stance, t + 1 / 60), GUARDIAN_SLAM.impactS)) impacts++
      expect(impacts, stance).toBe(1)
    }
  })

  it('keeps its glyphs and jaw open as it sets off from a bank or rears up: only the first stance starts buried', () => {
    expect(guardianShut(slamClock('first', 0))).toBe(true)
    for (const stance of ['wade', 'second', 'return', 'near', 'dive', 'rear', 'reared'] as const) {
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

  it('backs off to its site, sunk out of sight on the way, once the car is too near to lie down before it', () => {
    for (const stance of ['first', 'second', 'near'] as const) for (const broken of [0, 3, 4]) expect(nextStance(stance, 1, broken, early + 1, heartS)).toBe('rear')
    expect(rearSwapped('rear', 0)).toBe(false)
    expect(rearSwapped('rear', GUARDIAN_DIVE.sinkS)).toBe(true)
    expect(rearOffset('rear', GUARDIAN_DIVE.sinkS)).toBeLessThan(-GUARDIAN_RISE.depth * 0.95)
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

describe('an unbeaten Temple Guardian is there to shoot as the ride stops (#3049)', () => {
  const level = shippedLevel('level8')
  const curve = createTrackCurve(level.track)
  const table = buildArcTable(curve)
  const { heartS } = guardianThroat(table)!
  const profile = rideProfile(table, rideModel(level.track, table), 90)
  const eyeUp = EYE_HEIGHT * getTrackDimensions(level.track).trackScale
  const ground = createHeightFunction('jungle', sampleTrackPath((t) => curve.getPointAt(t)))(GUARDIAN_SITE.x, GUARDIAN_SITE.z)
  const { eye, brow } = GUARDIAN_BODY
  const left = [['an eye', 3, eye], ['its other eye', 3, [-eye[0], eye[1], eye[2]]], ['its heart', HEART_AT, brow]] as const

  /** The furthest off the middle of a view of `aspect` (1: its edge) that `part` gets from its rear to the run's end, on a ride `lag` s behind its profile, and whether a slam shuts it. */
  function ending(part: readonly [number, number, number], broken: number, aspect: number, lag: number) {
    const camera = new THREE.PerspectiveCamera(aspect < 1 ? MAX_VERTICAL_FOV : BASE_VERTICAL_FOV, aspect, 1, 5000)
    const body = new THREE.Object3D()
    body.rotation.order = 'YXZ'
    body.scale.setScalar(GUARDIAN_SCALE)
    body.position.set(GUARDIAN_SITE.x, footing(broken, ground, GUARDIAN_SITE.eyesY, GUARDIAN_SITE.heartY), GUARDIAN_SITE.z)
    const v = new THREE.Vector3()
    const arcAt = (s: number) => riddenAt(profile, s - lag)
    let reared = level.boss!.at
    while (arcAt(reared) < heartS - GUARDIAN_DIVE.lateAhead) reared += 1 / 30
    reared += GUARDIAN_STANCES.rear.afterS!
    let furthest = 0
    let shut = false
    for (let s = reared; s < RUN_SECONDS; s += 1 / 30) {
      const t = tAtDistance(table, arcAt(s))
      camera.position.copy(curve.getPointAt(t)).y += eyeUp
      camera.lookAt(v.copy(camera.position).add(curve.getTangentAt(t)))
      camera.updateMatrixWorld()
      body.rotation.set(GUARDIAN_LEAN.rest, Math.atan2(camera.position.x - body.position.x, camera.position.z - body.position.z), 0)
      body.updateMatrixWorld()
      v.fromArray(part).applyMatrix4(body.matrixWorld).project(camera)
      furthest = Math.max(furthest, Math.abs(v.x), Math.abs(v.y))
      shut ||= guardianShut(slamClock('reared', s - reared))
    }
    return { furthest, shut }
  }

  for (const [view, aspect] of [['an upright phone', 390 / 844], ['a desktop', 16 / 9]] as const) {
    // The ride review runs ~0.9 s behind the ride profile.
    it.each(left)(`holds %s open and inside the frame of ${view} from its rear to the run's end`, (_, broken, part) => {
      for (const lag of [0, 0.9]) {
        const { furthest, shut } = ending(part, broken, aspect, lag)
        expect(shut, `shut, ${lag} s behind`).toBe(false)
        expect(furthest, `off the middle, ${lag} s behind`).toBeLessThan(0.95)
      }
    })
  }
})

describe("the Temple Guardian's heart (#1419)", () => {
  it('is hit as drawn: the old brow glyph’s 75 on its brow, the spec’s small radius in its throat', () => {
    // On its brow it is drawn at the brow glyph's old size, which was hit at 75: reared (a miss, a late eye break, Boss Rush
    // and the Grand Tour, which have no throat), and rearing once its head has left the rails.
    expect(heartRadius('reared', false)).toBe(75)
    expect(heartRadius('rear', false)).toBe(75)
    const spec = TEMPLE_GUARDIAN.weakPoints.find((w) => w.id === 'heart')!
    for (const [stance, down] of [['lowered', true], ['dive', true], ['rear', true]] as const) expect(heartRadius(stance, down)).toBe(spec.radius)
    expect(spec.radius).toBeLessThan(75)
    expect(TEMPLE_GUARDIAN.weakPoints[HEART_AT]).toBe(spec)
  })
})

describe("the Temple Guardian's defeat", () => {
  it('bursts as many times head down as standing: the effects pool counts one of them (`GUARDIAN_DEFEAT_BURSTS`)', () => {
    expect(GUARDIAN_THROAT_BREAK_POINTS.length + GUARDIAN_THROAT_DUST_ALONG.length).toBe(GUARDIAN_DEFEAT_BURSTS)
    expect(GUARDIAN_BREAK_POINTS.length + GUARDIAN_DUST_ALONG.length).toBe(GUARDIAN_DEFEAT_BURSTS)
  })
})
