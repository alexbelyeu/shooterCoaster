/** The level's boss (#181): summon it, read it, hit it and count its events. */
import { type CollisionTarget, getCollisionTargets, processHit } from '@/combat/CollisionManager'
import { eventBus } from '@/core/EventBus'
import { currentPhase, exposedWeakPoints, hpFraction, weakPointHp } from '@/entities/bosses/bossModel'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { useGameStore } from '@/store/useGameStore'
import * as THREE from 'three'
import { BOSS_PROJECTILE_PREFIX, type E2EBossStage, e2eBoss } from '../e2eState'
import { _v, isBossTarget, probe } from './shared'
import { defineHook } from './defineHook'
import { FROST_SMEAR_EVENT, SNOWBALL_SPLAT_EVENT } from '@/ui/hud/SnowSplat'
import { BLIMP_CRASH_EVENT, BLIMP_RELEASE_EVENT, BLIMP_SET_DOWN_EVENT } from '@/track/towCatch.hot'

declare module '../e2eHook' {
  interface SCTestApi {
    /**
     * Bring the level's boss in now (tell, then arrival on the next frames) instead of at its level time.
     * Held for this run until its BossSpawner mounts (the level scene is a lazy chunk), never taken by the last run's.
     */
    summonBoss: () => void
    /** The level's boss: stage, hp, exposed weak points on screen, the body's on-screen box. */
    boss: () => E2EBoss
    /** n hits on the boss's exposed weak points (nearest first), each through processHit. Returns how many landed. */
    bossHit: (n: number) => number
    /** One hit on each of the boss's live projectiles (the Yeti's snowballs), through processHit. Returns how many landed. */
    projectileHit: () => number
    /** Seconds the boss moves per frame instead of the frame's game time, also with game time frozen (the level timer
     *  holds while it rises into place); null is normal play. */
    bossStep: number | null
    /** Counts of 'boss:spawn' / 'boss:hit' / 'boss:defeated' since load, of each boss's tell event (`BossSpec.tell.event`)
     *  by name, of the tow's hand-off (#1890): 'blimp:setDown', 'blimp:release' and 'blimp:crash', and of what got through on
     *  level 4 (#2261): the Yeti's snowballs (`splat`) and the brutes' thrown snowmen (`smear`). */
    bossEvents: { spawn: number; hit: number; defeated: number; tell: Record<string, number>; setDown: number; release: number; crash: number; splat: number; smear: number }
  }
}

export interface E2EBoss {
  stage: E2EBossStage
  hpFraction: number | null
  weakPointsLeft: number
  /** The phase being fought (`currentPhase`); null before the boss. */
  phase: number | null
  /** Exposed weak points: id, hp left, CSS px (origin top-left), NDC, whether inside the viewport, and whether open to shots now (not `retracted`). */
  exposed: { id: string; hp: number; x: number; y: number; ndcX: number; ndcY: number; onScreen: boolean; open: boolean }[]
  /** Projected bounds of the body (CSS px), its width / height as fractions of the canvas, and its centre (the world box's,
   *  CSS px) and whether that is inside the viewport. */
  box: { minX: number; minY: number; maxX: number; maxY: number; widthFrac: number; heightFrac: number; cx: number; cy: number; centreOnScreen: boolean } | null
  /** Its live projectiles (the Yeti's snowballs): NDC and whether inside the viewport. */
  projectiles: { ndcX: number; ndcY: number; onScreen: boolean }[]
  /** The bus event its tell sends (`BossSpec.tell.event`), counted in `bossEvents.tell`; null for none. */
  tellEvent: string | null
}

const _box = new THREE.Box3()
const _corner = new THREE.Vector3()

function readBoss(): E2EBoss {
  const h = e2eBoss.handle
  const out: E2EBoss = {
    stage: e2eBoss.stage, hpFraction: null, weakPointsLeft: 0, phase: null, exposed: [], box: null, projectiles: [], tellEvent: e2eBoss.tellEvent,
  }
  if (!h) return out
  const state = h.state()
  out.hpFraction = hpFraction(state)
  out.weakPointsLeft = state.hp.filter((hp) => hp > 0).length
  out.phase = currentPhase(state)
  const cam = probe.camera
  if (!cam) return out
  const { width, height } = probe.size
  for (const w of exposedWeakPoints(state)) {
    const part = h.parts.get(w.id)
    if (!part) continue
    part.getWorldPosition(_v).project(cam)
    out.exposed.push({
      id: w.id,
      hp: weakPointHp(state, w.id),
      x: ((_v.x + 1) / 2) * width,
      y: ((1 - _v.y) / 2) * height,
      ndcX: _v.x,
      ndcY: _v.y,
      onScreen: _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1,
      open: !state.retracted.has(w.id),
    })
  }
  for (const p of e2eBoss.projectiles?.() ?? []) {
    _v.copy(p).project(cam)
    out.projectiles.push({ ndcX: _v.x, ndcY: _v.y, onScreen: _v.z < 1 && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1 })
  }
  _box.setFromObject(h.body)
  if (_box.isEmpty()) return out
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (let i = 0; i < 8; i++) {
    _corner.set(i & 1 ? _box.max.x : _box.min.x, i & 2 ? _box.max.y : _box.min.y, i & 4 ? _box.max.z : _box.min.z).project(cam)
    if (_corner.z > 1) continue
    const x = Math.min(Math.max(((_corner.x + 1) / 2) * width, 0), width)
    const y = Math.min(Math.max(((1 - _corner.y) / 2) * height, 0), height)
    minX = Math.min(minX, x); maxX = Math.max(maxX, x)
    minY = Math.min(minY, y); maxY = Math.max(maxY, y)
  }
  _box.getCenter(_corner).project(cam)
  const centreOnScreen = _corner.z < 1 && Math.abs(_corner.x) <= 1 && Math.abs(_corner.y) <= 1
  const cx = ((_corner.x + 1) / 2) * width
  const cy = ((1 - _corner.y) / 2) * height
  if (minX < maxX) out.box = { minX, minY, maxX, maxY, widthFrac: (maxX - minX) / width, heightFrac: (maxY - minY) / height, cx, cy, centreOnScreen }
  return out
}

function bossHit(n: number): number {
  let landed = 0
  for (let i = 0; i < n; i++) {
    let best: CollisionTarget | null = null
    let bestD = Infinity
    for (const t of getCollisionTargets()) {
      if (!isBossTarget(t)) continue
      const d = probe.camera ? t.getPosition().distanceToSquared(probe.camera.position) : 0
      if (d < bestD) {
        bestD = d
        best = t
      }
    }
    if (!best) break
    processHit(best)
    landed++
  }
  return landed
}

function projectileHit(): number {
  const live = [...getCollisionTargets()].filter((t) => t.id.startsWith(BOSS_PROJECTILE_PREFIX))
  for (const t of live) processHit(t)
  return live.length
}

export default defineHook({
  install: (api) => {
    eventBus.on('boss:spawn', () => { api.bossEvents.spawn += 1 })
    eventBus.on('boss:hit', () => { api.bossEvents.hit += 1 })
    eventBus.on('boss:defeated', () => { api.bossEvents.defeated += 1 })
    eventBus.on(BLIMP_SET_DOWN_EVENT, () => { api.bossEvents.setDown += 1 })
    eventBus.on(BLIMP_RELEASE_EVENT, () => { api.bossEvents.release += 1 })
    eventBus.on(BLIMP_CRASH_EVENT, () => { api.bossEvents.crash += 1 })
    eventBus.on(SNOWBALL_SPLAT_EVENT, () => { api.bossEvents.splat += 1 })
    eventBus.on(FROST_SMEAR_EVENT, () => { api.bossEvents.smear += 1 })
    for (const event of new Set(Object.values(BOSS_SPECS).map((s) => s.tell.event))) {
      if (event !== undefined) eventBus.on(event, () => { api.bossEvents.tell[event] = (api.bossEvents.tell[event] ?? 0) + 1 })
    }
    return {
      summonBoss: () => { e2eBoss.summon = useGameStore.getState().runId },
      boss: readBoss,
      bossHit,
      projectileHit,
      bossStep: null,
      bossEvents: { spawn: 0, hit: 0, defeated: 0, tell: {}, setDown: 0, release: 0, crash: 0, splat: 0, smear: 0 },
    }
  },
})
