import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { DEATH_STYLES } from '@/effects/deathStyles'
import { createKillPop, finishKillPop, startKillPop } from '@/entities/enemies/killPop'
import { getCollisionTargets, processFlaggedHits, processHit, registerCollisionTarget, unregisterCollisionTarget } from './CollisionManager'
import { creditTo, shooter, type Player } from './hitFeedback'
import { checkPads } from './secondGun'
import { setBulletPool } from './projectiles/bulletPoolHandle'
import { fireShowstopper } from './showstopperBlast'
import { fireAtNDC } from './useShooting'

const camera = new THREE.PerspectiveCamera(75, 16 / 9)
const store = () => useGameStore.getState()

describe('two guns at once (#2693)', () => {
  let now = 10_000
  let fired: Player[] = []

  beforeEach(() => {
    fired = []
    now += 10_000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    store().startRun('level1', { mode: { mode: 'together', pads: 1 } })
    store().setPhase('playing')
    shooter.kills.fill(0)
    setBulletPool({ fire: (...args) => fired.push(args[7]) > 0 })
  })

  afterEach(() => {
    setBulletPool(null)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    for (const { id } of [...getCollisionTargets()]) unregisterCollisionTarget(id)
  })

  it('fires both guns at the full rate, each on its own clock', () => {
    for (let ms = 0; ms < 600; ms += 10, now += 10) {
      fireAtNDC(0, 0, camera)
      fireAtNDC(0.5, 0, camera, 1, true, true, 1)
    }
    expect(fired.filter((p) => p === 0)).toHaveLength(10)
    expect(fired.filter((p) => p === 1)).toHaveLength(10)
    expect(store().shotsFired).toBe(20)
  })

  /** An enemy that dies on its first hit, as `EnemyBase` has it. */
  const enemy = (id: string) => {
    const pop = createKillPop()
    const t = registerCollisionTarget({
      id,
      getPosition: () => new THREE.Vector3(0, 0, -50),
      radiusSq: 4,
      drawnBy: null,
      onHit: () => {
        unregisterCollisionTarget(id)
        startKillPop(pop, null, 100)
      },
    })
    const hit = (by: Player) => Object.assign(t, { hitThisFrame: true, firstHitThisFrame: true, hitBy: by })
    return { pop, hit }
  }

  it('pays a target both hit in one frame once, to one of them', () => {
    const { hit } = enemy('a')
    hit(0)
    hit(1)
    processFlaggedHits()
    processFlaggedHits()
    expect(store().score).toBe(100)
    expect(store().combo.count).toBe(1)
    expect(shooter.kills).toEqual([0, 1])
  })

  it('keeps one chain between them, and tells each kill apart when its pop ends', () => {
    const [a, b] = [enemy('a'), enemy('b')]
    a.hit(1)
    processFlaggedHits()
    b.hit(0)
    processFlaggedHits()
    expect(store().combo.count).toBe(2)
    const by: (Player | null)[] = []
    const onKill = () => by.push(shooter.now)
    eventBus.on('enemy:killed', onKill)
    for (const { pop } of [a, b]) finishKillPop(pop, null, new THREE.Vector3(), DEATH_STYLES.balloon)
    eventBus.off('enemy:killed', onKill)
    expect(by).toEqual([1, 0])
    expect(shooter.now).toBeNull()
    expect(shooter.kills).toEqual([1, 1])
  })

  it('gives the Showstopper to whoever fires it first', () => {
    camera.updateMatrixWorld()
    enemy('a')
    useGameStore.setState({ showstopper: true })
    expect(fireShowstopper(0, 0, camera, 1)).toBe(true)
    expect(fireShowstopper(0, 0, camera, 0)).toBe(false)
    expect(shooter.kills).toEqual([0, 1])
  })

  it("books what a second player's hit sets off later to them, its popup with it", () => {
    const { pop } = enemy('a')
    const by: (Player | null)[] = []
    const onPopup = () => by.push(shooter.now)
    eventBus.on('score-popup:screen', onPopup)
    creditTo(1, () => {
      processHit(getCollisionTargets()[0], false)
      eventBus.emit('score-popup:screen', {})
    })
    eventBus.off('score-popup:screen', onPopup)
    expect([pop.by, ...by]).toEqual([1, 1])
    expect(shooter).toEqual({ now: null, kills: [0, 1] })
  })

  const plug = (n: number) => vi.stubGlobal('navigator', { getGamepads: () => Array.from({ length: n }, () => ({ connected: true, mapping: 'standard' })) })

  it('stops the ride as it starts when a pad went while the world was loading', () => {
    store().startRun('level1', { mode: { mode: 'together', pads: 2 } })
    store().setPhase('loading')
    plug(2)
    expect(checkPads(false)).toBe(false)
    plug(1)
    expect(checkPads(false)).toBe(true)
    expect(store()).toMatchObject({ phase: 'loading', runMode: { pads: 1, lost: true } })
    expect(checkPads(true)).toBe(true)
    plug(2)
    expect(checkPads(true)).toBe(false)
    expect(store().runMode).toEqual({ mode: 'together', pads: 2, lost: false })
  })

  it('pauses a ride that is on when its only pad goes, once', () => {
    plug(0)
    expect(checkPads(false)).toBe(false)
    expect(store()).toMatchObject({ phase: 'paused', runMode: { pads: 0, lost: true } })
    store().setPhase('playing')
    checkPads(false)
    expect(store().phase).toBe('playing')
  })
})
