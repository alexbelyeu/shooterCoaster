import { describe, expect, it } from 'vitest'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { scoreLimits } from '@/levels/scoreLimits'
import {
  applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints, hpFraction, isDefeated, setRetracted, type BossState,
} from './bossModel'
import { YETI, YETI_SNOWBALL } from './bossSpecs'
import { inWindow, windowNowEpoch } from './bossCycle.hot'
import {
  CHEST_HOLD_S, THROW_S, YETI_ROAM, YETI_LAST_ROAR, YETI_ROAR, YETI_THROW, chestRetracted, heldRoarT, elbowPose, fistPose, lopeAt, passedCamera, riseOffset, snowballAt,
  throwArmAlive, throwSwing, toppleAngle, underFrameTop, type Point3,
} from './yetiMotion.hot'

const ids = (s: BossState) => exposedWeakPoints(s).map((w) => w.id)
const hit = (s: BossState, id: string, n: number) => {
  for (let i = 0; i < n; i++) s = applyHit(s, id)
  return s
}
const hpOf = (id: string) => YETI.weakPoints.find((w) => w.id === id)!.hp
const FIST_HP = hpOf('fist-l')
const atRoarTime = (s: BossState, roarT: number) => setRetracted(s, 'chest', chestRetracted(currentPhase(s) === 1, roarT))

describe('the Yeti spec', () => {
  it('both fists first, in either order; then the chest', () => {
    const start = createBossState(YETI)
    expect(ids(start)).toEqual(['fist-l', 'fist-r'])
    for (const order of [['fist-l', 'fist-r'], ['fist-r', 'fist-l']]) {
      let s = hit(start, order[0], FIST_HP)
      expect(ids(s)).toEqual([order[1]])
      s = hit(s, order[1], FIST_HP)
      expect(ids(s)).toEqual(['chest'])
      expect(isDefeated(hit(s, 'chest', hpOf('chest')))).toBe(true)
    }
  })

  it('the chest is exposed only while it roars, and a hit between roars does nothing', () => {
    let s = hit(hit(createBossState(YETI), 'fist-l', FIST_HP), 'fist-r', FIST_HP)
    const epoch = windowNowEpoch(YETI_LAST_ROAR, 10)
    for (let t = 10; t < 10 + 2 * YETI_LAST_ROAR.period; t += 0.1) {
      s = atRoarTime(s, t - epoch)
      expect(ids(s).includes('chest')).toBe(inWindow(YETI_LAST_ROAR, t - epoch))
    }
    s = atRoarTime(s, YETI_LAST_ROAR.first + YETI_LAST_ROAR.openS + 0.5)
    expect(applyHit(s, 'chest')).toBe(s)
  })

  it('in the first phase the roar never exposes the chest early', () => {
    const s = atRoarTime(createBossState(YETI), YETI_ROAR.first + 0.5)
    expect(inWindow(YETI_ROAR, YETI_ROAR.first + 0.5)).toBe(true)
    expect(ids(s)).toEqual(['fist-l', 'fist-r'])
  })

  it('scores 520; its snowballs are bonus kills the server allows, more than a 20 s fight can throw', () => {
    expect(bossMaxScore(YETI)).toBe(2 * 60 + 400)
    const level = getLevelConfig('level4')!
    expect(level.boss?.type).toBe('yeti')
    const limits = scoreLimits(level)
    const withoutSnowballs = scoreLimits({ ...level, boss: undefined })
    expect(limits.maxKills - withoutSnowballs.maxKills).toBe(YETI.weakPoints.length + YETI_SNOWBALL.max)
    expect(20 / (THROW_S + YETI_THROW.gapS)).toBeLessThan(YETI_SNOWBALL.max)
  })

  it('a hit on a fist moves hp; nothing else does', () => {
    const s = createBossState(YETI)
    expect(hpFraction(applyHit(s, 'fist-l'))).toBeLessThan(1)
    expect(applyHit(s, 'chest')).toBe(s)
  })
})

describe('yetiMotion', () => {
  it('leaves room between roars for a throw and a lope', () => {
    expect(YETI_ROAR.period - YETI_ROAR.openS).toBeGreaterThan(THROW_S + YETI_ROAM.lopeS)
  })

  it('shuts the last phase chest at most a second between roars, its fists gone and nothing else to shoot (#1288)', () => {
    expect(YETI_LAST_ROAR.period - YETI_LAST_ROAR.openS).toBeLessThanOrEqual(1)
  })

  it('throws with the preferred arm, the other when that fist is gone, none with no fists', () => {
    expect(throwArmAlive(0, true, true)).toBe(0)
    expect(throwArmAlive(1, true, true)).toBe(1)
    expect(throwArmAlive(0, false, true)).toBe(1)
    expect(throwArmAlive(1, true, false)).toBe(0)
    expect(throwArmAlive(0, false, false)).toBe(-1)
  })

  it('a throw winds up behind the head, snaps forward at release and comes back to rest', () => {
    expect(throwSwing(0)).toBe(0)
    expect(throwSwing(YETI_THROW.windupS - 0.01)).toBe(-1)
    expect(throwSwing(YETI_THROW.windupS + YETI_THROW.followS * 0.25)).toBeCloseTo(1)
    expect(throwSwing(THROW_S)).toBe(0)
    const rest = fistPose({ x: 0, y: 0, z: 0 }, 1, 0, 0, 0)
    const back = fistPose({ x: 0, y: 0, z: 0 }, 1, 0, -1, 0)
    const up = fistPose({ x: 0, y: 0, z: 0 }, -1, 1, 0, 0)
    expect(back.y).toBeGreaterThan(rest.y)
    expect(back.z).toBeLessThan(rest.z)
    expect(up.y).toBeGreaterThan(rest.y)
    expect(up.x).toBeLessThan(0)
    const elbow = elbowPose({ x: 0, y: 0, z: 0 }, 1, rest)
    expect(elbow.x).toBeGreaterThan(0)
  })

  it('climbs up from below the ridge and topples backwards', () => {
    expect(riseOffset(0)).toBeLessThan(-500)
    expect(riseOffset(10)).toBeCloseTo(0)
    expect(toppleAngle(-1)).toBe(0)
    expect(toppleAngle(10)).toBeLessThan(-1.2)
  })

  it('lopes in hops to its next ridge', () => {
    const lope = { t: 0, lift: 0 }
    expect(lopeAt(lope, 0).t).toBe(0)
    expect(lopeAt(lope, YETI_ROAM.lopeS).t).toBe(1)
    expect(lopeAt(lope, YETI_ROAM.lopeS / (2 * YETI_ROAM.hops)).lift).toBeCloseTo(YETI_ROAM.hopHeight)
  })

  it('a snowball arcs from the fist to the point beside the camera and reports passing it once', () => {
    const from: Point3 = { x: 0, y: 600, z: 0 }
    const to: Point3 = { x: 1000, y: 0, z: 0 }
    const out = { x: 0, y: 0, z: 0 }
    expect(snowballAt(out, from, to, 0)).toEqual(from)
    expect(snowballAt(out, from, to, 1)).toEqual(to)
    expect(snowballAt(out, from, to, 0.5).y).toBeGreaterThan(300 + YETI_THROW.arc - 1)
    let passes = 0
    let prev = 0
    for (let s = 0; s < 1.2; s += 0.07) {
      if (passedCamera(prev, s)) passes++
      prev = s
    }
    expect(passes).toBe(1)
  })

  it('holds its head under the frame top for the rider\'s pitch', () => {
    const top = 0.5 * Math.tan(Math.PI / 4)
    expect(underFrameTop(0, 0, top)).toBe(true)
    expect(underFrameTop(0.49, 0, top)).toBe(true)
    expect(underFrameTop(0.51, 0, top)).toBe(false)
    // Looking up a lift, the same ridge sits lower in the frame; looking down a drop, higher.
    expect(underFrameTop(0.7, 0.3, top)).toBe(true)
    expect(underFrameTop(0.3, -0.3, top)).toBe(false)
  })
})

describe('heldRoarT (#1145)', () => {
  const closing = YETI_LAST_ROAR.first + YETI_LAST_ROAR.openS - YETI_LAST_ROAR.rampS
  it('holds the last phase roar at the start of its close while the chest is being hit', () => {
    expect(heldRoarT(true, closing + 0.2, 0.1)).toBeCloseTo(closing)
    expect(inWindow(YETI_LAST_ROAR, heldRoarT(true, closing + 0.2, 0.1))).toBe(true)
  })
  it('lets it close once the rider lets up, before the last phase, and leaves an earlier roar time alone', () => {
    expect(heldRoarT(true, closing + 0.2, CHEST_HOLD_S)).toBe(closing + 0.2)
    expect(heldRoarT(false, closing + 0.2, 0)).toBe(closing + 0.2)
    expect(heldRoarT(true, closing - 1, 0)).toBe(closing - 1)
    expect(heldRoarT(true, YETI_LAST_ROAR.first + YETI_LAST_ROAR.openS + 0.5, 0)).toBe(YETI_LAST_ROAR.first + YETI_LAST_ROAR.openS + 0.5)
  })
})
