import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { RUN_SECONDS } from '@/levels/pacing'
import { scoreLimits } from '@/levels/scoreLimits'
import { AURORA_INTENSITY_EVENT } from '@/levels/environments/biomes/arctic/aurora'
import {
  applyHit, bossMaxScore, createBossState, currentPhase, exposedWeakPoints, hpFraction, isDefeated, setRetracted, type BossState,
} from './bossModel'
import { YETI, YETI_SNOWBALL } from './bossSpecs'
import { YETI_BODY } from './bossBodies'
import { inWindow, smooth, timeToWindow } from './bossCycle.hot'
import { YETI_BOARD } from './yetiBoard.hot'
import { drawToCentre, lobAt } from './bossProjectile.hot'
import { SLAB_UP, snowballLetBy } from './yetiSnowball'
import { eventBus } from '@/core/EventBus'
import { useGameStore } from '@/store/useGameStore'
import { SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import {
  THROW_S, YETI_FLURRY, YETI_RISE, YETI_LAST_ROAR, YETI_REEL_S, YETI_ROAR, YETI_THROW, YETI_WARNING, chestHarm, chestRetracted, elbowPose, fistPose, flurryBall, flurryT, flurryThrowT, leapAt,
  SLAB_STAND, YETI_BOARD_BY_S, YETI_FRAME, YETI_LEAP, YETI_SLAB, YETI_STAND, YETI_STANDS, YETI_LAST_FIST_IN, frameCeiling, openingRoarT, ridgeFit, opensWithThrow, packedFist, riseOffset, slabPose, throwArmAlive, throwSwing,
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
  it('leaves room between roars for a throw', () => {
    expect(YETI_ROAR.period - YETI_ROAR.openS).toBeGreaterThan(THROW_S)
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

  it('climbs up from below the ridge', () => {
    expect(riseOffset(0)).toBeLessThan(-500)
    expect(riseOffset(10)).toBeCloseTo(0)
  })

  it('opens its fists only once it has hauled itself over the ridge (#2321)', () => {
    expect(YETI_RISE.openS).toBeLessThan(YETI_RISE.riseS)
    expect(riseOffset(YETI_RISE.openS)).toBeGreaterThan(-0.05 * YETI_RISE.depth)
  })

  it('gives up its fists in time for a player at 2 hits a second to beat its chest before the run ends (#2321, #2414)', () => {
    const arrives = 39.3
    const chestS = hpOf('chest') / 2
    expect(arrives + YETI_BOARD_BY_S + YETI_REEL_S + chestS).toBeLessThan(RUN_SECONDS - 1)
  })

  it('falls to one hit a second once its fists are given up, at its full eleven hits to a rider who broke them (#3359)', () => {
    const arrives = 39.3
    const shots = (boardAt: number) => Math.ceil(hpOf('chest') / chestHarm(boardAt))
    expect(arrives + YETI_BOARD_BY_S + YETI_REEL_S + shots(YETI_BOARD_BY_S)).toBeLessThan(RUN_SECONDS - 2)
    expect(shots(YETI_BOARD_BY_S - 0.1)).toBe(hpOf('chest'))
  })

  it('draws its last fist in towards its midline (#2005)', () => {
    const out = fistPose({ x: 0, y: 0, z: 0 }, -1, 0, 0, 0).x
    const last = fistPose({ x: 0, y: 0, z: 0 }, -1, 0, 0, 0, 1)
    expect(last.x).toBeCloseTo(out * (1 - YETI_LAST_FIST_IN))
    expect(last.x).toBeLessThan(0)
  })
})

describe('its flurry aboard (#3071)', () => {
  const starts = YETI_LAST_ROAR.first + YETI_LAST_ROAR.openS

  it('comes between two roars, every throw with its follow-through, and leaves time to climb a car before the second is under way', () => {
    expect(flurryT(YETI_LAST_ROAR.first)).toBe(-1)
    expect(flurryT(starts - 0.01)).toBe(-1)
    expect(flurryT(starts + 0.1)).toBeCloseTo(0.1)
    const lasts = YETI_FLURRY.balls * (YETI_FLURRY.windupS + YETI_FLURRY.followS)
    expect(flurryT(starts + lasts)).toBe(-1)
    expect(lasts + YETI_BOARD.climbS).toBeLessThan(YETI_LAST_ROAR.period - YETI_LAST_ROAR.openS + YETI_BOARD.gripS)
  })

  it('throws its balls one after another', () => {
    const throwS = YETI_FLURRY.windupS + YETI_FLURRY.followS
    expect([0.1, throwS + 0.1, 2 * throwS + 0.1].map(flurryBall)).toEqual([0, 1, 2])
    expect(flurryThrowT(throwS + 0.1)).toBeCloseTo(0.1)
  })

  it('has him landed on the train before his first roar there is over', () => {
    expect(YETI_REEL_S + YETI_LAST_ROAR.openS).toBeGreaterThan(YETI_BOARD.boundS)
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

describe('the warning throw (#2261)', () => {
  it('winds up longer, flies slower and bigger than the rest, straight at the rider, and starts before the first roar', () => {
    expect(YETI_WARNING.windupS).toBeGreaterThanOrEqual(1.5 * YETI_THROW.windupS)
    expect(YETI_WARNING.flightS).toBeGreaterThan(YETI_THROW.flightS)
    expect(YETI_WARNING.scale).toBeGreaterThan(1)
    expect(YETI_WARNING.side).toBe(0)
    expect(opensWithThrow(false, 0, YETI_WARNING.readyS)).toBe(true)
    expect(throwSwing(YETI_WARNING.windupS - 0.01, YETI_WARNING)).toBe(-1)
    expect(throwSwing(YETI_WARNING.windupS + YETI_WARNING.followS, YETI_WARNING)).toBe(0)
  })

  it('is on the middle of the view, whole, for at least 1.2 s before it lands, from well off the look', () => {
    const camera = { x: 0, y: 0, z: 0 }
    const forward = { x: 0, y: 0, z: -1 }
    const from = { x: 1400 * 0.4, y: 1400 * 0.6, z: -1400 }
    const out = { x: 0, y: 0, z: 0 }
    let centredS = 0
    for (let t = 0; t < YETI_WARNING.flightS; t += 1 / 60) {
      const s = t / YETI_WARNING.flightS
      drawToCentre(lobAt(out, from, camera, s, YETI_WARNING.arc), camera, forward, smooth(s / YETI_WARNING.centredBy))
      if (out.z < 0 && Math.hypot(out.x, out.y) < 0.2 * -out.z) centredS += 1 / 60
    }
    expect(centredS).toBeGreaterThanOrEqual(1.2)
  })

  it('a first miss, or any with his slab up (#3084), only splats and keeps the chain; a second breaks it', () => {
    const store = useGameStore.getState
    const splats: unknown[] = []
    const onSplat = (side: unknown) => splats.push(side)
    eventBus.on(SNOWBALL_SPLAT_EVENT, onSplat)
    store().resetCombo()
    for (let i = 0; i < 20; i++) store().registerKill()
    snowballLetBy(0)
    expect(store().combo.count).toBe(20)
    SLAB_UP.value = true
    snowballLetBy(0)
    SLAB_UP.value = false
    expect(store().combo.count).toBe(20)
    snowballLetBy(1)
    expect(store().combo.count).toBe(0)
    expect(splats).toEqual([0, 0, 1])
    eventBus.off(SNOWBALL_SPLAT_EVENT, onSplat)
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

describe('ridgeFit (#2172, #2414)', () => {
  const R = YETI_BODY.fistRest[1]
  const out = { scale: 0 }

  it('stands full size with room, smaller and higher in the drifts under a low ceiling, its resting fists kept', () => {
    expect(ridgeFit(out, 1e6, 0, 500)).toBe(0)
    expect(out.scale).toBe(YETI_STAND.scale)
    const ceil = 1100
    const raise = ridgeFit(out, ceil, 0, 500)
    expect(out.scale).toBeLessThan(YETI_STAND.scale)
    expect(raise + out.scale * YETI_FRAME.crown).toBeCloseTo(ceil)
    expect(raise + out.scale * R).toBeCloseTo(YETI_STAND.scale * R)
  })

  it('never stands over the snow, and no smaller than its floor', () => {
    expect(ridgeFit(out, 0.9 * YETI_FRAME.crown, 0, 20)).toBe(20)
    ridgeFit(out, 0, 0, 500)
    expect(out.scale).toBe(YETI_FRAME.minScale)
  })
})

describe('its stands (#2414)', () => {
  it('leaps from wall to wall, then to the middle: each stand on another side of the rails', () => {
    for (let i = 1; i < YETI_STANDS.length; i++) expect(Math.sign(YETI_STANDS[i].across)).not.toBe(Math.sign(YETI_STANDS[i - 1].across))
  })

  it('has landed from each leap before the next, the last before it boards the train', () => {
    const leaves = [...YETI_STANDS.map((s) => s.at), YETI_BOARD_BY_S]
    for (let i = 1; i < leaves.length; i++) expect(leaves[i] - leaves[i - 1]).toBeGreaterThan(YETI_LEAP.s)
  })

  it('a leap goes high over the rails and lands on the snow', () => {
    const leap = { t: 0, lift: 0 }
    expect(leapAt(leap, 0)).toEqual({ t: 0, lift: 0 })
    expect(leapAt(leap, YETI_LEAP.s / 2).lift).toBeCloseTo(YETI_LEAP.height)
    expect(leapAt(leap, YETI_LEAP.s).t).toBe(1)
    expect(leap.lift).toBeCloseTo(0)
  })
})

describe('its fists by night (#2952)', () => {
  it('packs the hand it is winding up, then the other once it has thrown', () => {
    expect(packedFist(-1, false, 1, true, true)).toBe(1)
    expect(packedFist(1, false, 0, true, true)).toBe(1)
    expect(packedFist(1, true, 0, true, true)).toBe(0)
  })

  it('never shuts its last fist', () => {
    for (const next of [0, 1]) for (const thrown of [false, true]) {
      expect(packedFist(next, thrown, next, true, false)).toBe(-1)
      expect(packedFist(next, thrown, next, false, true)).toBe(-1)
    }
  })
})

describe('the slab (#2414)', () => {
  it('two chunks or more are up to shoot while its fists are shut behind it', () => {
    expect(YETI_SLAB.drops + 1).toBeGreaterThanOrEqual(2)
    expect(YETI_SLAB.pool).toBeGreaterThan(YETI_SLAB.drops)
  })

  it('hides the Yeti for under 0.8 s, and is hurled before it leaves the stand (#3301)', () => {
    const standS = YETI_STANDS[SLAB_STAND + 1].at - YETI_STANDS[SLAB_STAND].at - YETI_LEAP.s
    expect(YETI_SLAB.holdS).toBeGreaterThan(YETI_SLAB.riseS)
    expect(YETI_SLAB.holdS).toBeLessThan(0.8)
    expect(standS).toBeGreaterThan(YETI_SLAB.holdS)
  })

  it('comes up from the floes to stand before its fists, a chunk in each quarter', () => {
    const at = (i: number, u: number) => slabPose({ x: 0, y: 0, z: 0 }, i, u)
    expect(at(0, 0).y).toBeLessThan(at(0, YETI_SLAB.riseS).y - 400)
    const quarters = [0, 1, 2, 3].map((i) => at(i, 1))
    expect(new Set(quarters.map((p) => `${Math.sign(p.x)},${Math.sign(p.y - YETI_SLAB.y)}`)).size).toBe(4)
    for (const p of quarters) expect(p.z).toBeGreaterThan(YETI_BODY.fistForward[2])
  })
})
