import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '@/store/useGameStore'
import { eventBus } from '@/core/EventBus'
import { gameClockStep } from '@/core/gameClock'
import { registerCollisionTarget, unregisterCollisionTarget, type CollisionTarget } from '@/combat/CollisionManager'
import { COMBO_HOLD } from '@/combat/comboRuntime.hot'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import { glanceOff } from '@/combat/glance'
import { BOSS_DEFEAT_BURST_OFFSETS, BOSS_PART_DEATH_STYLE, fallOf, type DeathLayer, type DeathStyle } from '@/effects/deathStyles'
import { flashMesh, restoreMesh } from '@/entities/enemies/hitFlash'
import { createKillPop, finishKillPop, startKillPop, tickKillPop, type KillPop } from '@/entities/enemies/killPop'
import { getLevelConfig } from '@/levels/LevelRegistry'
import { afterDark } from '@/levels/environments/nightPreset'
import { e2eBoss, isE2E } from '@/testing/e2eState'
import type { ArcTable } from '@/track/arcLength'
import type { TowMechanic } from '@/track/mechanics'
import type { HeightFunction } from '@/utils/terrainNoise'
import {
  applyHit, createBossState, currentPhase, forfeitWeakPoint, hitScore, hpFraction, isDefeated, isExposed, setRetracted, weakPointHp, wornHarm,
  type BossSpec, type BossState, type WeakPointSpec,
} from './bossModel'

const BOSS_HIT_FLASH_MS = 60
const _eventAt = new THREE.Vector3()
const _burstAt = new THREE.Vector3()

export interface BossFrame {
  root: THREE.Group
  parts: ReadonlyMap<string, THREE.Group>
  camera: THREE.Camera
  state: BossState
  dt: number
  age: number
  /** -1 while it fights. */
  sinceDefeat: number
  /** Hide a weak point for now or show it again (`BossState.retracted`); its target follows at once. */
  retract: (weakPoint: string, retracted: boolean) => void
  /** Give a weak point up unhit and unscored (`forfeitWeakPoint`): the fight moves on without it (the Kraken's dive, #1747). */
  forfeit: (weakPoint: string) => void
  /** Its weak points are hit at `scale` times their spec radius from now on (the Yeti shrunk aboard the train, #1385). */
  scaleHits: (scale: number) => void
  /** What a hit takes until the next frame: 1 before each `move`, which may set less, a binary fraction (0.25) so hit points still come out whole (the Giant Scorpion under the sand, #2910), or more (a late one in its sinkhole, #3233); times the part's `wornHarm`. */
  harm: number
  /** A Night Ride (`afterDark`, #2948): a boss swaps one of his day's moves for one he makes only then. */
  night: boolean
}

export interface BossProps {
  id: string
  /** False while dormant: mounted hidden with the level so the shader warm-up covers it. */
  active: boolean
  /** True during its tell (`spec.tell.seconds` before it arrives), while still dormant. */
  incoming: boolean
  /** True from the frame it arrives, before React has rendered `active`: its tell is over (#2836). */
  arrived?: () => boolean
  onDone: () => void
  track: ArcTable
  /** Terrain as drawn. */
  groundFn: HeightFunction
  /** The track's tow (#1426): the Golden Blimp carries the car over it. */
  tow?: TowMechanic
}

interface BossBaseProps extends Omit<BossProps, 'track' | 'groundFn' | 'tow'> {
  spec: BossSpec
  move: (frame: BossFrame) => void
  /** Its tell, each frame while `incoming` (game seconds, gated like `move`); its bus event is `spec.tell.event`, which BossSpawner emits. */
  tell?: (dt: number) => void
  /** Its bounds are the boss's on-screen size (e2e `boss().box`). */
  body: ReactNode
  rigging?: ReactNode
  /** `night`: how it looks after dark in the phase being fought (#2952), left out by day and in the others. */
  renderWeakPoint: (weakPoint: WeakPointSpec, exposed: boolean, night?: 'open' | 'shut') => ReactNode
  /** Seconds from its defeat to its exit; a function is read each frame (the Golden Blimp holds the car to the tow's end). */
  exitSeconds: number | (() => number)
  /** Each destroyed weak point's burst. */
  deathStyle?: DeathStyle
  /** What it falls in (`fallOf`): its world's stuff, at each of `BOSS_DEFEAT_BURST_OFFSETS` around the body. */
  defeatBurst?: readonly DeathLayer[]
  /** How much wider and bigger a giant's fall is, so it clears him. */
  fallScale?: number
  /** World space, not moved with the body (e.g. the Yeti's snowballs). */
  children?: ReactNode
}

interface PartFx {
  flashMs: number
  /** A destroyed part's kill pop, the same as an enemy's. */
  pop: KillPop
  /** Boss age of its last glance (`WeakPointSpec.glances`). */
  glancedAt: number
}

/** `position`s are shared scratch vectors: read them in the listener, don't keep them. */
export interface BossSpawnEvent {
  id: string
  name: string
  /** The body where it arrives (the first frame it is placed). */
  position: THREE.Vector3
}
export interface BossHitEvent {
  id: string
  weakPoint: string
  hpFraction: number
  destroyed: boolean
  /** What the hit added, at `multiplier`; 0 when it destroyed the part, whose `enemy:killed` reports its points. */
  score: number
  multiplier: number
  /** The weak point hit, and its hit radius. */
  position: THREE.Vector3
  radius: number
}
export interface BossDefeatedEvent {
  id: string
  position: THREE.Vector3
}

/**
 * One collision target per exposed weak point, re-synced inside the hit (not an effect) so the
 * next hit in the same JS turn already sees the new phase; each destroyed part is a normal kill.
 */
export default function BossBase({
  id,
  active,
  incoming,
  arrived,
  onDone,
  spec,
  move,
  tell,
  body,
  rigging,
  renderWeakPoint,
  exitSeconds,
  deathStyle = BOSS_PART_DEATH_STYLE,
  defeatBurst,
  fallScale = 1,
  children,
}: BossBaseProps) {
  const camera = useThree((s) => s.camera)
  const rootRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const stateRef = useRef(createBossState(spec))
  const [, setPhaseVersion] = useState(0)
  const parts = useRef(new Map<string, THREE.Group>()).current
  const fx = useRef<PartFx[]>(spec.weakPoints.map(() => ({ flashMs: 0, pop: createKillPop(), glancedAt: -Infinity }))).current
  /** Its registered collision targets by key, so `scaleHits` can resize them. */
  const registered = useRef(new Map<string, CollisionTarget>()).current
  const hitScale = useRef(1)
  /** The weak points `retract` changed during this frame's `move` (e2e only). */
  const flipped = useRef(new Set<string>()).current
  /** `killer`: the weak point whose hit beat it. */
  const clock = useRef({ age: 0, defeatedAt: -1, killer: -1, told: false, placed: false, announced: false })
  // `harm` from the start: a hit can land before the first frame callback fills the rest in (#3389).
  const frame = useRef({ harm: 1 } as BossFrame).current
  const [night] = useState(() => {
    const { currentLevel, runVariant } = useGameStore.getState()
    return afterDark(getLevelConfig(currentLevel ?? '')?.biome, runVariant)
  })
  // Two clocks: the fight's starts on the arrival frame (that frame moves 0), whatever the tell already ran.
  const [gameStep] = useState(gameClockStep)
  const [tellStep] = useState(gameClockStep)
  const positions = useMemo(() => spec.weakPoints.map(() => new THREE.Vector3()), [spec])

  const targetId = useCallback((wp: string) => `boss:${id}:${wp}`, [id])

  const publishHud = useCallback(
    (state: BossState, defeated: boolean, harm = 1) =>
      useGameStore.getState().setBoss({ name: spec.name, hp: state.hp, maxHp: spec.weakPoints.map((w) => w.hp), harm, defeated }),
    [spec],
  )

  const syncRef = useRef<(state: BossState) => void>(() => {})

  const hit = useCallback(
    (wpId: string) => {
      const before = stateRef.current
      const store = useGameStore.getState()
      const index = spec.weakPoints.findIndex((w) => w.id === wpId)
      const worn = wornHarm(spec.weakPoints[index]?.worn, store.timeRemaining)
      const after = applyHit(before, wpId, frame.harm * worn)
      if (after === before) return
      stateRef.current = after
      const part = parts.get(wpId)
      const partFx = fx[index]
      const destroyed = weakPointHp(after, wpId) <= 0
      const points = hitScore(before, after, wpId, worn)
      const { multiplier } = store.combo
      if (destroyed) {
        if (isDefeated(after)) clock.current.killer = index
        startKillPop(partFx.pop, part, points)
        syncRef.current(after)
        setPhaseVersion((v) => v + 1)
      } else {
        store.addScore(points)
        partFx.flashMs = BOSS_HIT_FLASH_MS
        part?.traverse(flashMesh)
      }
      publishHud(after, false, frame.harm)
      const position = part?.getWorldPosition(_eventAt) ?? bodyRef.current?.getWorldPosition(_eventAt) ?? _eventAt
      const event: BossHitEvent = {
        id, weakPoint: wpId, hpFraction: hpFraction(after), destroyed,
        score: destroyed ? 0 : points * multiplier, multiplier,
        position, radius: spec.weakPoints[index].radius * hitScale.current,
      }
      eventBus.emit('boss:hit', event)
    },
    [id, spec, parts, fx, publishHud],
  )

  /** A shot off a shut weak point that `glances` (#1889). */
  const glance = useCallback((wpId: string, i: number) => {
    const part = parts.get(wpId)
    if (part && glanceOff(fx[i], clock.current.age, part.getWorldPosition(_eventAt))) eventBus.emit('boss:glance', id, wpId)
  }, [id, fx, parts])

  syncRef.current = (state: BossState) => {
    let open = false
    spec.weakPoints.forEach((w, i) => {
      const shieldKey = `boss-shield:${id}:${w.id}`
      const shield = !!w.glances && state.retracted.has(w.id) && weakPointHp(state, w.id) > 0 && w.phase === currentPhase(state)
      if (shield && !registered.has(shieldKey)) {
        registered.set(shieldKey, registerCollisionTarget({
          id: shieldKey,
          kind: 'shield',
          getPosition: () => parts.get(w.id)?.getWorldPosition(positions[i]) ?? positions[i].set(0, -9999, 0),
          radiusSq: w.radius ** 2,
          onHit: () => glance(w.id, i),
        }))
      } else if (!shield && registered.has(shieldKey)) {
        registered.delete(shieldKey)
        unregisterCollisionTarget(shieldKey)
      }
      const key = targetId(w.id)
      const want = isExposed(state, w.id)
      open ||= want
      if (want && !registered.has(key)) {
        const position = positions[i]
        const target = registerCollisionTarget({
          id: key,
          drawnBy: () => parts.get(w.id) ?? null,
          getPosition: () => parts.get(w.id)?.getWorldPosition(position) ?? position.set(0, -9999, 0),
          radiusSq: (w.radius * hitScale.current) ** 2,
          onHit: () => hit(w.id),
          weakPoint: true,
        })
        registered.set(key, target)
      } else if (!want && registered.has(key)) {
        registered.delete(key)
        unregisterCollisionTarget(key)
      }
    })
    // Its own lull holds the chain, as its arrival does (#2128): from its banner to its first open window, and from each
    // window's shutting to the next's opening (#2170). An open window's hits keep the chain alive (`processHit`).
    const beaten = isDefeated(state)
    COMBO_HOLD.boss = !open && !beaten
    if (beaten) COMBO_HOLD.won = true
  }

  const targetKeys = useMemo(() => spec.weakPoints.map((w) => targetId(w.id)), [spec, targetId])

  const scaleHits = useCallback((scale: number) => {
    if (scale === hitScale.current) return
    hitScale.current = scale
    for (let i = 0; i < spec.weakPoints.length; i++) {
      const target = registered.get(targetKeys[i])
      if (target) target.radiusSq = (spec.weakPoints[i].radius * scale) ** 2
    }
  }, [registered, spec, targetKeys])

  const retract = useCallback((wpId: string, retracted: boolean) => {
    const before = stateRef.current
    const after = setRetracted(before, wpId, retracted)
    if (after === before) return
    // Two calls a frame that disagree commit a render on every frame (#1502); the smoke fails on this error.
    if (isE2E) {
      if (flipped.has(wpId)) console.error(`boss ${spec.name}: ${wpId} retracted and shown again in one frame`)
      flipped.add(wpId)
    }
    stateRef.current = after
    syncRef.current(after)
    // A flash in flight would restore the old (exposed) material over the new one.
    const i = spec.weakPoints.findIndex((w) => w.id === wpId)
    if (i >= 0) fx[i].flashMs = 0
    parts.get(wpId)?.traverse(restoreMesh)
    setPhaseVersion((v) => v + 1)
  }, [])

  const forfeit = useCallback((wpId: string) => {
    const after = forfeitWeakPoint(stateRef.current, wpId)
    if (after === stateRef.current) return
    stateRef.current = after
    syncRef.current(after)
    publishHud(after, false)
    setPhaseVersion((v) => v + 1)
  }, [publishHud])

  useEffect(() => {
    if (!active) return
    syncRef.current(stateRef.current)
    publishHud(stateRef.current, false)
    return () => {
      for (const key of registered.keys()) unregisterCollisionTarget(key)
      registered.clear()
      COMBO_HOLD.boss = false
      useGameStore.getState().setBoss(null)
    }
  }, [active, publishHud, registered])

  useEffect(() => {
    if (!isE2E || !bodyRef.current) return
    const handle = { body: bodyRef.current, parts, state: () => stateRef.current }
    e2eBoss.handle = handle
    return () => {
      if (e2eBoss.handle === handle) e2eBoss.handle = null
    }
  }, [parts])

  const finishPop = useCallback(
    (index: number) => {
      const w = spec.weakPoints[index]
      const part = parts.get(w.id)
      const { pop } = fx[index]
      if (!part) {
        pop.active = false
        return
      }
      part.visible = false
      pop.active = false
      // The last pop to end defeats it: a part shot just before the final one can still be popping.
      const defeats = isDefeated(stateRef.current) && clock.current.defeatedAt < 0 && !fx.some((f) => f.pop.active)
      finishKillPop(pop, part, part.getWorldPosition(new THREE.Vector3()), deathStyle, index === clock.current.killer ? { bossPart: w.id, big: true } : { bossPart: w.id })
      if (!defeats) return
      clock.current.defeatedAt = clock.current.age
      publishHud(stateRef.current, true)
      if (isE2E) e2eBoss.stage = 'defeated'
      const event: BossDefeatedEvent = { id, position: bodyRef.current?.getWorldPosition(new THREE.Vector3()) ?? part.getWorldPosition(new THREE.Vector3()) }
      eventBus.emit('boss:defeated', event)
      const fall = defeatBurst && fallOf(defeatBurst, fallScale)
      if (fall) for (const o of BOSS_DEFEAT_BURST_OFFSETS) getExplosionPool()?.explode(_burstAt.copy(o).multiplyScalar(fallScale).add(event.position), fall)
    },
    [id, spec, parts, fx, publishHud, deathStyle, defeatBurst, fallScale],
  )

  useFrame(() => {
    const root = rootRef.current
    const { phase, timeScale } = useGameStore.getState()
    const c = clock.current
    const testStep = isE2E ? (window.__SC_TEST__?.bossStep ?? null) : null
    if (!root || phase !== 'playing' || !(active || incoming)) return
    // Till React renders the arrival it waits: a tell run on by a frame there threw one more burst on some runners.
    if (!active && arrived?.()) return
    // The tell's first frame and the arrival frame always run, even with game time frozen.
    if (timeScale === 0 && (active ? c.placed : c.told) && testStep === null) return
    // On the game clock, like the waves and the enemies: on the frame's delta a boss moved with the frame rate, not the level.
    const moved = active ? gameStep() : tellStep()
    const dt = testStep ?? moved
    if (!active) {
      c.told = true
      if (isE2E) e2eBoss.told = true
      tell?.(dt)
      return
    }
    c.placed = true

    for (let i = 0; i < fx.length; i++) {
      const f = fx[i]
      if (f.pop.active) {
        if (tickKillPop(f.pop, dt)) finishPop(i)
      } else if (f.flashMs > 0) {
        f.flashMs -= dt * 1000
        if (f.flashMs <= 0) parts.get(spec.weakPoints[i].id)?.traverse(restoreMesh)
      }
    }

    const sinceDefeat = c.defeatedAt < 0 ? -1 : c.age - c.defeatedAt
    frame.root = root
    frame.parts = parts
    frame.camera = camera
    frame.state = stateRef.current
    frame.dt = dt
    frame.age = c.age
    frame.sinceDefeat = sinceDefeat
    frame.retract = retract
    frame.forfeit = forfeit
    frame.scaleHits = scaleHits
    frame.harm = 1
    frame.night = night
    flipped.clear()
    move(frame)
    // Announced once placed, so the arrival is heard from where the boss is.
    if (!c.announced) {
      c.announced = true
      // eslint-disable-next-line sc/no-hot-path-alloc -- once per boss, on its arrival frame
      const event: BossSpawnEvent = { id, name: spec.name, position: (bodyRef.current ?? root).getWorldPosition(_eventAt) }
      eventBus.emit('boss:spawn', event)
    }
    c.age += dt
    if (sinceDefeat >= (typeof exitSeconds === 'number' ? exitSeconds : exitSeconds())) onDone()
  })

  const state = stateRef.current
  return (
    <>
      <group ref={rootRef} visible={active}>
        <group ref={bodyRef}>{body}</group>
        {rigging}
        {spec.weakPoints.map((w) => (
          <group
            key={w.id}
            position={w.offset as [number, number, number]}
            ref={(g) => {
              if (g) parts.set(w.id, g)
              else parts.delete(w.id)
            }}
          >
            {renderWeakPoint(w, isExposed(state, w.id), night && w.phase === currentPhase(state) ? (isExposed(state, w.id) ? 'open' : 'shut') : undefined)}
          </group>
        ))}
      </group>
      {children}
    </>
  )
}
