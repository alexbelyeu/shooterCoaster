import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { sfx } from '@/audio/sfx'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { eventBus } from '@/core/EventBus'
import { levelSeconds } from '@/core/gameClock'
import { GLINTS, type DeathLayer, type DeathStyle } from '@/effects/deathStyles'
import { getExplosionPool } from '@/effects/explosionPoolHandle'
import type { BossDefeatedEvent } from '@/entities/bosses/BossBase'
import { encoreEndsAt } from '@/levels/bossWin'
import { ENCORE_PRIZE } from '@/levels/scoring'
import { useGameStore } from '@/store/useGameStore'
import { e2eEncore, isE2E } from '@/testing/e2eState'
import { prefersReducedMotion } from '@/ui/reducedMotion'
import { AHEAD, FLOURISH, LAST_SCALE, PRIZE_HIT_RADIUS, PRIZE_SIZE, FLOATS, encorePrizeAt, prizeDue, prizeGone, yawToRider, type PrizeMotion } from './encore.hot'
import { sunShaded } from './paintedParts'
import { prizeTarget } from './prizeTarget'
import { useDispose } from './useDispose'

/** A world's prizes: vertex-painted (`paintedParts.ts`), facing +z and about 1 in radius, the one he scatters and the bigger last one, and the card that names them. */
export interface EncorePrizes {
  label: string
  prize: () => THREE.BufferGeometry
  last: () => THREE.BufferGeometry
  /** What they burst into (`stuff`), and the boss in his fall (`fallOf`): at most 40 glow pieces, the glints take the rest of a slot. */
  burst: readonly DeathLayer[]
  /** How they move, `FLOATS` unless given. */
  motion?: PrizeMotion
}

/** The size a prize bursts at, and the last one with the flourish over it. */
const BURSTS = [1, 2.4]

const LAST = ENCORE_PRIZE.count - 1
/** How fast the prizes' heading follows the rider's look, 1 / s. */
const FOLLOW = 14
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _look = new THREE.Vector3()

/**
 * The encore (#2686, `encore.hot.ts`): a boss beaten early bursts into his world's prizes, bonus targets hung in the rider's
 * view (`ENCORE_PRIZE`), and the run ends on a flourish once they are gone. Two instanced draws, nothing drawn till then.
 */
export default function Encore({ prizes }: { prizes: EncorePrizes }) {
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([])
  const runId = useGameStore((s) => s.runId)
  const parts = useMemo(() => ({
    geometries: [sunShaded(prizes.prize()), sunShaded(prizes.last())],
    // Unlit and out of the fog, a little over white: they read the same in the desert's sun, under the sea and in the mine's dark.
    // Double-sided: the scarab's flat wings show from behind as it spins.
    material: new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.3, 1.3, 1.3), toneMapped: false, fog: false, side: THREE.DoubleSide }),
  }), [prizes])
  useDispose(parts)
  const bursts = useMemo(() => BURSTS.map((scale): DeathStyle => ({
    layers: [GLINTS(['#ffffff']), ...prizes.burst],
    lifetime: 1.8, scale, flash: 5, sound: 'pop',
  })), [prizes])

  const run = useMemo(() => ({
    targets: Array.from({ length: ENCORE_PRIZE.count }, (_, i) =>
      prizeTarget(ENCORE_PRIZE.idPrefix + i, i === LAST ? PRIZE_HIT_RADIUS * LAST_SCALE : PRIZE_HIT_RADIUS, i === LAST ? ENCORE_PRIZE.last : ENCORE_PRIZE.score, bursts[i === LAST ? 1 : 0],
        () => meshes.current[i === LAST ? 1 : 0], i === LAST ? { big: true } : undefined)),
    /** Level seconds of the kill and of the last call, while the encore is on. */
    beatenAt: 0,
    lastCall: -1,
    from: new THREE.Vector3(),
    look: new THREE.Vector3(),
    time: 0,
    left: 0,
  }), [runId, bursts])

  useEffect(() => {
    const onDefeated = (data: unknown) => {
      const beatenAt = levelSeconds()
      const endsAt = encoreEndsAt(beatenAt)
      if (endsAt === null || useGameStore.getState().chainLostAt !== null) return
      run.beatenAt = run.time = beatenAt
      run.lastCall = endsAt - FLOURISH
      run.from.copy((data as BossDefeatedEvent).position)
    }
    eventBus.on('boss:defeated', onDefeated)
    return () => {
      eventBus.off('boss:defeated', onDefeated)
      run.targets.forEach((p) => unregisterCollisionTarget(p.id))
      if (isE2E) e2eEncore.up = null
    }
  }, [run])

  useFrame(({ camera }) => {
    const [small, big] = meshes.current
    if (!small || !big) return
    const { phase, chainLostAt } = useGameStore.getState()
    if (phase === 'paused') return
    // Hidden until a prize is up: an idle encore is no scene object (the smoke's budget counts visible meshes).
    small.count = big.count = 0
    small.visible = big.visible = false
    if (run.lastCall < 0 || phase !== 'playing') return
    const t = levelSeconds()
    const since = t - run.beatenAt
    camera.getWorldDirection(_look)
    if (run.left === 0) {
      run.look.copy(_look)
      eventBus.emit('run:encore', run.lastCall + FLOURISH)
    }
    run.look.lerp(_look, 1 - Math.exp(-FOLLOW * (t - run.time))).normalize()
    run.time = t

    let up = 0
    for (const p of run.targets) if (p.leftAt >= 0) up++
    while (prizeDue(run.left, up, since, run.lastCall - run.beatenAt)) {
      const p = run.targets[run.left++]
      p.leftAt = t
      p.from.copy(run.from)
      registerCollisionTarget(p)
      up++
      if (run.left === 1) eventBus.emit('wave:announce', prizes.label, 'line')
    }

    const still = prefersReducedMotion()
    const motion = prizes.motion ?? FLOATS
    const yaw = yawToRider(run.look)
    // One Chain (#2566): its ride is over with the chain.
    const closing = t >= run.lastCall || chainLostAt !== null
    for (let i = 0; i < run.left; i++) {
      const p = run.targets[i]
      if (p.leftAt < 0) continue
      const age = t - p.leftAt
      encorePrizeAt(i, age, p.from, camera.position, run.look, still, motion, p.at)
      if (closing || prizeGone(i, age)) {
        p.leftAt = -1
        up--
        unregisterCollisionTarget(p.id)
        if (closing) getExplosionPool()?.explode(p.at, bursts[i === LAST ? 1 : 0])
        continue
      }
      const mesh = i === LAST ? big : small
      _s.setScalar(PRIZE_SIZE * (i === LAST ? LAST_SCALE : 1) * Math.min(1, age * 5))
      if (still) _q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw)
      else motion.turn(i, age, yaw, _q)
      mesh.visible = true
      mesh.setMatrixAt(mesh.count++, _m.compose(p.at, _q, _s))
      mesh.instanceMatrix.needsUpdate = true
    }
    if (isE2E) e2eEncore.up = up
    if (!closing && (run.left < ENCORE_PRIZE.count || up > 0)) return

    // The flourish, then the results.
    run.lastCall = -1
    if (isE2E) e2eEncore.up = null
    eventBus.emit('run:encore', t + FLOURISH)
    sfx().bell(null)
    getExplosionPool()?.explode(_look.multiplyScalar(AHEAD).add(camera.position), bursts[1])
  })

  return parts.geometries.map((geometry, i) => (
    <instancedMesh key={i} ref={(m) => { meshes.current[i] = m }} args={[geometry, parts.material, i ? 1 : LAST]} frustumCulled={false} />
  ))
}
