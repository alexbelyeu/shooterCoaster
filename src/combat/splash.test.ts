import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { checkSubmission } from '../../api/_lib/rules'
import { LEVEL_LIMITS } from '../../api/_lib/levelLimits'
import { applyHit, createBossState, exposedWeakPoints, hitScore, isDefeated } from '@/entities/bosses/bossModel'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { getAllLevels } from '@/levels/LevelRegistry'
import { SCORE_VALUES } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { getCollisionTargets, processFlaggedHits, registerCollisionTarget, unregisterCollisionTarget, type TargetSpec } from './CollisionManager'
import { splashHits, spreads } from './splash.hot'
import { gun as liveWire } from '@/levels/environments/biomes/city/gun'
import { gun as confetti } from '@/levels/environments/biomes/themePark/gun'
import { WEAPONS, type WorldGunId } from './weapons/weaponTypes'
import { addWorldGun } from './weapons/worldGun'

addWorldGun(confetti)
addWorldGun(liveWire)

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

/** A target `across` half screen heights right of the middle of the view, `depth` units ahead. */
function target(id: string, across: number, extra: Partial<TargetSpec> = {}, depth = 200) {
  const at = new THREE.Vector3((across * depth) / camera.projectionMatrix.elements[5], 0, -depth)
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

  it('stops where the gap is too wide or the screen ends', () => {
    target('a', 0.8)
    target('off', 1.9)
    target('wide', -0.5)
    expect(shoot('liveWire', 'a')).toEqual(['a'])
  })
})

describe.each(['confetti', 'liveWire'] as const)('%s', (gun) => {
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
