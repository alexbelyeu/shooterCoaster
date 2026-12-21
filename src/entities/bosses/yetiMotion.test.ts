import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { scoreLimits } from '@/levels/scoreLimits'
import { AURORA_INTENSITY_EVENT } from '@/levels/environments/biomes/arctic/aurora'
import {
  applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints, hpFraction, isDefeated, setRetracted, type BossState,
} from './bossModel'
import { YETI, YETI_SNOWBALL } from './bossSpecs'
import { YETI_BODY } from './bossBodies'
import { sightClear } from '@/utils/terrainNoise'
import { inWindow, timeToWindow } from './bossCycle.hot'
import {
  CHEST_HOLD_S, THROW_S, YETI_RISE, YETI_ROAM, YETI_LAST_ROAR, YETI_REEL_S, YETI_ROAR, YETI_THROW, chestRetracted, heldRoarT, elbowPose, fistPose, lopeAt,
  YETI_FRAME, YETI_STAND, YETI_LAST_FIST_IN, frameCeiling, openingRoarT, ridgeFit, restingFistsInSight, opensWithThrow, riseOffset, throwArmAlive, throwSwing, toppleAngle,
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
  it("its tell flares the aurora (#1336)", () => {
    expect(YETI.tell.event).toBe(AURORA_INTENSITY_EVENT)
    expect(YETI.tell.eventArg).toBeGreaterThan(1)
  })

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
    const epoch = 10 - YETI_LAST_ROAR.first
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

  it('reels at most a second from its last broken fist before the chest opens (#2005)', () => {
    expect(YETI_REEL_S).toBeGreaterThan(0)
    expect(YETI_REEL_S).toBeLessThanOrEqual(1)
    expect(chestRetracted(true, YETI_LAST_ROAR.first - YETI_REEL_S)).toBe(true)
    expect(chestRetracted(true, YETI_LAST_ROAR.first)).toBe(false)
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

  it('draws its last fist in towards its midline (#2005)', () => {
    const out = fistPose({ x: 0, y: 0, z: 0 }, -1, 0, 0, 0).x
    const last = fistPose({ x: 0, y: 0, z: 0 }, -1, 0, 0, 0, 1)
    expect(last.x).toBeCloseTo(out * (1 - YETI_LAST_FIST_IN))
    expect(last.x).toBeLessThan(0)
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

describe('the opening throw (#1692)', () => {
  it('comes once it has risen, though its first roar is nearer than a throw, and only before that roar', () => {
    expect(YETI_ROAR.first).toBeGreaterThanOrEqual(YETI_RISE.riseS)
    expect(timeToWindow(YETI_ROAR, YETI_RISE.riseS)).toBeLessThan(THROW_S)
    expect(opensWithThrow(false, 0, YETI_RISE.riseS)).toBe(true)
    expect(opensWithThrow(false, 1, YETI_RISE.riseS)).toBe(false)
    expect(opensWithThrow(false, 0, YETI_ROAR.first)).toBe(false)
    expect(opensWithThrow(true, 0, 0)).toBe(false)
  })

  it('holds the first roar shut until it is thrown, then lets it open', () => {
    let roarT: number = YETI_RISE.riseS
    for (let age = 0; age < THROW_S; age += 1 / 60) {
      roarT = openingRoarT(roarT + 1 / 60, true)
      expect(inWindow(YETI_ROAR, roarT)).toBe(false)
    }
    expect(inWindow(YETI_ROAR, openingRoarT(roarT + 1 / 60, false))).toBe(true)
    expect(openingRoarT(YETI_ROAR.first + 1, false)).toBe(YETI_ROAR.first + 1)
  })
})

describe('frameCeiling (#2172)', () => {
  const ndcY = (cam: THREE.Camera, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).project(cam).y

  it('is the height that projects at the given fraction up the frame, for a level or pitched camera', () => {
    for (const pitch of [0, 0.15, -0.2]) {
      const cam = new THREE.PerspectiveCamera(80, 16 / 9, 1, 5000)
      cam.position.set(30, 100, 40)
      cam.rotation.set(pitch, 0.3, 0, 'YXZ')
      cam.updateMatrixWorld()
      const x = 30 - 1200 * Math.sin(0.3) + 200
      const z = 40 - 1200 * Math.cos(0.3)
      const y = frameCeiling(cam.matrixWorldInverse.elements, cam.projectionMatrix.elements, x, z, 0.88)
      expect(ndcY(cam, x, y, z)).toBeCloseTo(0.88, 6)
    }
  })

  it('is Infinity for a point behind the camera', () => {
    const cam = new THREE.PerspectiveCamera(80, 16 / 9, 1, 5000)
    cam.updateMatrixWorld()
    expect(frameCeiling(cam.matrixWorldInverse.elements, cam.projectionMatrix.elements, 0, 500, 0.88)).toBe(Infinity)
  })
})

describe('ridgeFit (#2172, #2179)', () => {
  const R = YETI_BODY.fistRest[1]
  const out = { scale: 0 }

  it('stands full size with room, smaller and higher in the drifts under a low ceiling, its resting fists kept', () => {
    expect(ridgeFit(out, 1e6, 0, 500, YETI_FRAME.minScale)).toBe(0)
    expect(out.scale).toBe(YETI_STAND.scale)
    const ceil = 1100
    const raise = ridgeFit(out, ceil, 0, 500, YETI_FRAME.minScale)
    expect(out.scale).toBeLessThan(YETI_STAND.scale)
    expect(raise + out.scale * YETI_FRAME.crown).toBeCloseTo(ceil)
    expect(raise + out.scale * R).toBeCloseTo(YETI_STAND.scale * R)
  })

  it('never stands over the snow, and no smaller than its floor, which a lower floor lets it go under to keep its crown in', () => {
    const raise = ridgeFit(out, 0.9 * YETI_FRAME.crown, 0, 20, YETI_FRAME.minScale)
    expect(raise).toBe(20)
    const ceil = 944
    const m = ridgeFit(out, ceil, 0, 500, YETI_FRAME.minScale)
    expect(out.scale).toBe(YETI_FRAME.minScale)
    expect(m + out.scale * YETI_FRAME.crown).toBeGreaterThan(ceil)
    const r = ridgeFit(out, ceil, 0, 500, YETI_FRAME.cutScale)
    expect(out.scale).toBeGreaterThan(YETI_FRAME.cutScale)
    expect(out.scale).toBeLessThan(YETI_FRAME.minScale)
    expect(r + out.scale * YETI_FRAME.crown).toBeCloseTo(ceil)
  })
})

describe('restingFistsInSight (#2192)', () => {
  // The eye at the origin, the Yeti 1000 down +z facing it: its resting fists stand ±300·scale across, 110·scale nearer.
  const crest = (hides: (x: number) => boolean) => (x: number, z: number) => (Math.abs(z - 500) < 50 && hides(x) ? 1000 : 0)
  const fists = (ground: (x: number, z: number) => number) => restingFistsInSight(ground, 0, 100, 0, 0, 400, 1000, 1)

  it('counts both on open snow', () => {
    expect(fists(() => 0)).toBe(2)
  })

  it('counts neither behind a crest with a gap only in front of its middle', () => {
    expect(fists(crest((x) => Math.abs(x) > 30))).toBe(0)
    // The line to its middle, all that counted before, is clear.
    expect(sightClear(crest((x) => Math.abs(x) > 30), 0, 100, 0, 0, 400, 1000)).toBe(true)
  })

  it('counts the one fist a crest leaves in sight', () => {
    expect(fists(crest((x) => x > 30))).toBe(1)
    expect(fists(crest((x) => x < -30))).toBe(1)
  })

  it('stands its fists wider the bigger it is', () => {
    // A crest only past 200 across hides the fists of a Yeti at full size (±420 at 1000) but not at 0.55 (±165).
    const ground = crest((x) => Math.abs(x) > 100)
    expect(restingFistsInSight(ground, 0, 100, 0, 0, 400, 1000, YETI_STAND.scale)).toBe(0)
    expect(restingFistsInSight(ground, 0, 100, 0, 0, 400, 1000, YETI_FRAME.cutScale)).toBe(2)
  })
})

