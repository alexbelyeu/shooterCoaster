import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { checkSubmission } from '../../api/_lib/rules'
import { LEVEL_LIMITS } from '../../api/_lib/levelLimits'
import { applyHit, createBossState, currentPhase, exposedWeakPoints, hitScore, isDefeated } from '@/entities/bosses/bossModel'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { FIGURE_RADIUS } from '@/effects/deathStyles'
import { setExplosionPool } from '@/effects/explosionPoolHandle'
import { getAllLevels } from '@/levels/LevelRegistry'
import { SCORE_VALUES } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { getCollisionTargets, registerCollisionTarget, unregisterCollisionTarget, type TargetSpec } from './CollisionManager'
import { breakCombo, resetComboRuntime } from './comboRuntime.hot'
import { BLAST_RADIUS, BOSS_HITS, blastHits, inBlast, loadsShowstopper } from './showstopper'
import { fireShowstopper } from './showstopperBlast'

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

const store = () => useGameStore.getState()
const chain = (links: number) => {
  for (let i = 0; i < links; i++) store().registerKill()
}

const camera = new THREE.PerspectiveCamera(75, 16 / 9, 1, 5000)
camera.updateMatrixWorld()

/** A target `up` half screen heights above the middle of the view, 200 units ahead, gone after `life` hits. */
function target(id: string, up: number, life: number, extra: Partial<TargetSpec> = {}) {
  const at = new THREE.Vector3(0, up, 0.5).unproject(camera).setLength(200)
  const hits = { count: 0 }
  registerCollisionTarget({
    id, getPosition: () => at, radiusSq: 1,
    onHit: () => {
      if (++hits.count >= life) unregisterCollisionTarget(id)
    },
    ...extra,
  } as TargetSpec)
  return hits
}

beforeEach(() => {
  for (const t of [...getCollisionTargets()]) unregisterCollisionTarget(t.id)
  resetComboRuntime()
  store().startRun('level1')
  useGameStore.setState({ phase: 'playing' })
})

describe('loading a Showstopper', () => {
  it('happens at 25 links and every 50 after', () => {
    const at = Array.from({ length: 200 }, (_, i) => i + 1).filter((n) => loadsShowstopper(n - 1, n))
    expect(at).toEqual([25, 75, 125, 175])
    expect(loadsShowstopper(20, 30)).toBe(true)
    expect(loadsShowstopper(26, 74)).toBe(false)
    expect(loadsShowstopper(75, 1)).toBe(false)
  })

  it('holds one, through a longer chain and a lost one', () => {
    chain(24)
    expect(store().showstopper).toBe(false)
    chain(1)
    expect(store().showstopper).toBe(true)
    chain(60)
    breakCombo()
    expect(store().showstopper).toBe(true)
  })

  it('starts a new run empty', () => {
    chain(25)
    store().restartRun('pause')
    expect(store().showstopper).toBe(false)
  })
})

describe('firing it', () => {
  it('needs one loaded and the ride on, and spends it', () => {
    const enemy = target('e', 0, 1)
    expect(fireShowstopper(0, 0, camera)).toBe(false)
    useGameStore.setState({ showstopper: true, phase: 'paused' })
    expect(fireShowstopper(0, 0, camera)).toBe(false)
    expect(store().showstopper).toBe(true)
    useGameStore.setState({ phase: 'playing' })
    expect(fireShowstopper(0, 0, camera)).toBe(true)
    expect(enemy.count).toBe(1)
    expect(fireShowstopper(0, 0, camera)).toBe(false)
  })

  it('brings down what is inside a third of the screen height, armour and all, and nothing outside it', () => {
    const near = target('near', BLAST_RADIUS - 0.01, 1)
    const armoured = target('armoured', 0.1, 6)
    const far = target('far', BLAST_RADIUS + 0.05, 1)
    useGameStore.setState({ showstopper: true })
    fireShowstopper(0, 0, camera)
    expect([near.count, armoured.count, far.count]).toEqual([1, 6, 0])
    expect(getCollisionTargets().map((t) => t.id)).toEqual(['far'])
  })

  it('takes several hits off an open boss weak point, none off a shut one, and leaves bystanders and pickups be', () => {
    const open = target('boss:x:a', 0, 99, { weakPoint: true })
    const left = (['shield', 'bystander', 'decoy', 'pickup', 'switch', 'prop'] as const).map((kind) => target(kind, 0, 1, { kind } as Partial<TargetSpec>))
    useGameStore.setState({ showstopper: true })
    fireShowstopper(0, 0, camera)
    expect(open.count).toBe(BOSS_HITS)
    expect(left.map((h) => h.count)).toEqual([0, 0, 0, 0, 0, 0])
  })

  it.each([[0, 0], [0.95, 0.95], [-0.95, -0.95]])("draws the world's figure once, whole on screen and wider than what it hits, aimed at %f, %f", (x, y) => {
    const showstopper = vi.fn()
    setExplosionPool({ explode: vi.fn(), puff: vi.fn(), showstopper })
    useGameStore.setState({ showstopper: true })
    fireShowstopper(x, y, camera)
    setExplosionPool(null)
    expect(showstopper).toHaveBeenCalledTimes(1)
    const [ahead, scale] = showstopper.mock.calls[0] as [THREE.Vector3, number]
    const at = (dx: number, dy: number) => new THREE.Vector3(dx, dy, 0).multiplyScalar(scale * FIGURE_RADIUS).add(ahead).add(camera.position).project(camera)
    const radius = at(0, 1).y - at(0, 0).y
    expect(radius).toBeGreaterThan(BLAST_RADIUS)
    for (const edge of [at(1, 0), at(-1, 0), at(0, 1), at(0, -1)]) expect(Math.max(Math.abs(edge.x), Math.abs(edge.y))).toBeLessThan(1.001)
  })

  it('is no shot for accuracy or the ghost', () => {
    target('e', 0, 1)
    useGameStore.setState({ showstopper: true })
    fireShowstopper(0, 0, camera)
    expect([store().hits, store().shotsFired]).toEqual([0, 0])
  })

  it('counts a target the blast touches', () => {
    expect(inBlast(0, BLAST_RADIUS + 0.05, 0.06)).toBe(true)
    expect(inBlast(0, BLAST_RADIUS + 0.05, 0.04)).toBe(false)
    expect(blastHits({ kind: 'bonus' })).toBeGreaterThan(0)
  })
})

describe('the online board', () => {
  it.each(getAllLevels().map((l) => [l.id, l] as const))('takes %s played with every kill at 5× and its boss beaten by blasts', (id, level) => {
    let score = 0
    let kills = 0
    for (const w of level.enemies) {
      kills += w.count
      score += w.count * SCORE_VALUES[w.type] * 5
    }
    if (level.boss) {
      let state = createBossState(BOSS_SPECS[level.boss.type])
      for (let blasts = 0; !isDefeated(state) && blasts < 99; blasts++) {
        // One blast round every weak point open as it goes off.
        for (const w of exposedWeakPoints(state)) {
          const phase = currentPhase(state)
          for (let n = 0; n < BOSS_HITS && currentPhase(state) === phase; n++) {
            const after = applyHit(state, w.id)
            if (after === state) break
            score += hitScore(state, after, w.id) * 5
            state = after
          }
        }
      }
      expect(isDefeated(state)).toBe(true)
      kills += state.spec.weakPoints.length
    }
    expect(score).toBeLessThanOrEqual(LEVEL_LIMITS[id].maxScore)
    expect(checkSubmission({ level: id, initials: 'AAA', score, seed: 1, kills, accuracy: 1, version: 'dev' })).toMatchObject({ ok: true })
  })
})
