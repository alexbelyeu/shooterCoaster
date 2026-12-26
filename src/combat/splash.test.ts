import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { checkSubmission } from '../../api/_lib/rules'
import { LEVEL_LIMITS } from '../../api/_lib/levelLimits'
import { applyHit, createBossState, exposedWeakPoints, hitScore, isDefeated } from '@/entities/bosses/bossModel'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { getAllLevels } from '@/levels/LevelRegistry'
import { SCORE_VALUES } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { getCollisionTargets, processFlaggedHits, registerCollisionTarget, unregisterCollisionTarget, type HitInfo, type TargetSpec } from './CollisionManager'
import { splashHits, spreads } from './splash.hot'
import { collideSegment, type SegmentTarget } from './projectiles/bulletMotion.hot'
import { WORLD_GUNS } from '@/testing/worldGuns'
import { WEAPONS, type WorldGunId } from './weapons/weaponTypes'
import { addWorldGun } from './weapons/worldGun'

const GUNS = Object.values(WORLD_GUNS)
GUNS.forEach(addWorldGun)
const SPREADING = GUNS.filter((g) => g.shot.reach).map((g) => g.id)

// zustand's persist wants window.localStorage; a bare in-memory one is enough here.
vi.hoisted(() => {
  const data = new Map<string, string>()
  ;(globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  }
})

const camera = new THREE.PerspectiveCamera(75, 16 / 9, 1, 5000)
camera.updateMatrixWorld()

let hit: string[] = []

/** A target `across` half screen heights right (and `up` above) of the middle of the view, `depth` units ahead. */
function target(id: string, across: number, extra: Partial<TargetSpec> = {}, depth = 200, up = 0) {
  const halfHeight = depth / camera.projectionMatrix.elements[5]
  const at = new THREE.Vector3(across * halfHeight, up * halfHeight, -depth)
  registerCollisionTarget({
    id, getPosition: () => at, radiusSq: 1,
    onHit: () => {
      hit.push(id)
    },
    ...extra,
  } as TargetSpec)
}

/** One pull of `gun` whose bullet meets `id`; the ids it hit, in order of name. */
function shoot(gun: WorldGunId, id: string): string[] {
  hit = []
  const t = getCollisionTargets().find((c) => c.id === id)!
  t.hitThisFrame = true
  t.firstHitThisFrame = true
  t.splash = spreads(t, WEAPONS[gun]) ? WEAPONS[gun] : null
  splashHits(getCollisionTargets(), camera)
  processFlaggedHits()
  return hit.sort()
}

beforeEach(() => {
  for (const t of [...getCollisionTargets()]) unregisterCollisionTarget(t.id)
  useGameStore.getState().startRun('level1')
})

describe('a burst', () => {
  it('takes what is close to the target hit, on screen and in depth', () => {
    target('a', 0)
    target('b', 0.2)
    target('c', -0.25)
    target('far', 0.5)
    target('horizon', 0.1, {}, 2000)
    expect(shoot('confetti', 'a')).toEqual(['a', 'b', 'c'])
  })

  it('takes no more than its number', () => {
    for (let i = 0; i < 9; i++) target(`t${i}`, i * 0.02)
    expect(shoot('confetti', 't0')).toHaveLength(6)
  })
})

describe('a chain', () => {
  it('jumps on from each target to the nearest next one', () => {
    for (const [i, x] of [-1.6, -0.9, -0.2, 0.5, 1.2].entries()) target(`t${i}`, x)
    expect(shoot('liveWire', 't0')).toEqual(['t0', 't1', 't2', 't3', 't4'])
  })

  it("counts only its bullet's own target as the pull's (#2459): the rest are no trick shot", () => {
    const pulls: Record<string, number | null> = {}
    for (const [i, x] of [-0.9, -0.2, 0.5].entries()) target(`t${i}`, x, { onHit: (h: HitInfo) => void (pulls[`t${i}`] = h.pull) } as Partial<TargetSpec>)
    getCollisionTargets().find((c) => c.id === 't0')!.pull = 7
    shoot('liveWire', 't0')
    expect(pulls).toEqual({ t0: 7, t1: null, t2: null })
  })

  it('stops where the gap is too wide or the screen ends', () => {
    target('a', 0.8)
    target('off', 1.9)
    target('wide', -0.5)
    expect(shoot('liveWire', 'a')).toEqual(['a'])
  })
})

describe('a row and a column', () => {
  beforeEach(() => {
    target('a', 0)
    target('left', -1)
    target('right', 1.2)
    target('above', 0.05, {}, 200, 0.7)
    target('below', 0, {}, 200, -0.6)
    target('corner', 0.5, {}, 200, 0.5)
  })

  it('takes what is level with the target hit', () => {
    expect(shoot('sidewinder', 'a')).toEqual(['a', 'left', 'right'])
  })

  it('takes what is straight above and below it', () => {
    expect(shoot('chalkLine', 'a')).toEqual(['a', 'above', 'below'])
  })
})

describe('the three other chains', () => {
  it('Wildfire crosses a dense pack but not a gap the Live Wire jumps', () => {
    for (let i = 0; i < 12; i++) target(`t${i}`, i * 0.12)
    expect(shoot('wildfire', 't0')).toHaveLength(10)
    target('lone', -0.7)
    expect(shoot('wildfire', 'lone')).toEqual(['lone'])
    expect(shoot('liveWire', 'lone')).toHaveLength(5)
  })

  it('the Canary goes on to the nearest two, however far across the screen', () => {
    target('a', -1.6)
    target('b', 1.6)
    target('c', 0, {}, 200, 0.9)
    target('d', 1.7)
    expect(shoot('canary', 'a')).toEqual(['a', 'b', 'c'])
  })

  it('the Twin Fang takes one beside what it bites', () => {
    target('a', 0)
    target('b', 0.2)
    target('c', 0.4)
    expect(shoot('twinFang', 'a')).toEqual(['a', 'b'])
  })
})

describe.each(GUNS.map((g) => g.id))('a bullet of the %s', (gun) => {
  /** One bullet's hits along a line down the middle of `targets`, 100 units apart. */
  function fly(targets: { id: string; kind?: string; weakPoint?: true }[]): string[] {
    const order: string[] = []
    const line = targets.map((t, i) => ({ ...t, radiusSq: 100, hitThisFrame: false, getPosition: () => ({ x: 0, y: 0, z: -100 * (i + 1) }) }))
    const bullet = {
      prev: { x: 0, y: 0, z: 0 }, position: { x: 0, y: 0, z: -1000 }, hitScale: 1, weapon: WEAPONS[gun],
      pierce: WEAPONS[gun].pierce, hitCount: 0, hitTargets: new Array<SegmentTarget | null>(16).fill(null), answered: false,
    }
    collideSegment(bullet, line, null, (t) => {
      t.hitThisFrame = true
      order.push(t.id)
    }, true)
    return order
  }

  it('takes one hit off a boss, however many weak points it crosses', () => {
    expect(fly([{ id: 'boss:1', weakPoint: true }, { id: 'boss:2', weakPoint: true }, { id: 'boss:3', weakPoint: true }])).toEqual(['boss:1'])
  })

  it('never hits a climber, even one shot at', () => {
    expect(fly([{ id: 'climber', kind: 'bystander' }])).toEqual([])
    expect(fly([{ id: 'climber', kind: 'bystander' }, { id: 'pest' }])).toEqual(['pest'])
  })

  it('is stopped by an ice statue, unless it is the Snowball, which smashes it and rolls on', () => {
    expect(fly([{ id: 'ice', kind: 'statue' }, { id: 'penguin' }])).toEqual(gun === 'snowball' ? ['ice', 'penguin'] : ['ice'])
  })
})

describe.each(SPREADING)('%s', (gun) => {
  it('leaves alone what a Showstopper does, and every weak point but the one shot', () => {
    target('a', 0)
    for (const kind of ['bystander', 'decoy', 'shield', 'pickup', 'switch', 'prop'] as const) target(kind, 0.05, { kind } as Partial<TargetSpec>)
    target('boss:1', 0.05, { weakPoint: true })
    target('boss:2', 0.06, { weakPoint: true })
    expect(shoot(gun, 'a')).toEqual(['a'])
    expect(shoot(gun, 'boss:1')).toEqual(['a', 'boss:1'])
    for (const kind of ['bystander', 'pickup', 'prop']) expect(shoot(gun, kind)).toEqual([kind])
  })

  it('counts one hit for accuracy however many it takes', () => {
    target('a', 0)
    target('b', 0.1)
    useGameStore.setState({ phase: 'playing' })
    useGameStore.getState().registerShot()
    expect(shoot(gun, 'a')).toEqual(['a', 'b'])
    expect(useGameStore.getState()).toMatchObject({ hits: 1, shotsFired: 1 })
  })
})

describe('the online board', () => {
  it.each(getAllLevels().map((l) => [l.id, l] as const))('takes %s with every kill at 5× and its boss beaten a hit a pull', (id, level) => {
    let score = 0
    let kills = 0
    for (const w of level.enemies) {
      kills += w.count
      score += w.count * SCORE_VALUES[w.type] * 5
    }
    if (level.boss) {
      let state = createBossState(BOSS_SPECS[level.boss.type])
      for (let pulls = 0; !isDefeated(state) && pulls < 999; pulls++) {
        const part = exposedWeakPoints(state)[0]
        const after = applyHit(state, part.id)
        score += hitScore(state, after, part.id) * 5
        state = after
      }
      expect(isDefeated(state)).toBe(true)
      kills += state.spec.weakPoints.length
    }
    expect(score).toBeLessThanOrEqual(LEVEL_LIMITS[id].maxScore)
    expect(checkSubmission({ level: id, initials: 'AAA', score, seed: 1, kills, accuracy: 1, version: 'dev' })).toMatchObject({ ok: true })
  })
})
