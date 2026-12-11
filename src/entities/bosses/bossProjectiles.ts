import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { eventBus } from '@/core/EventBus'
import { CAMERA_TRAUMA_EVENT } from '@/combat/screenShake.hot'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { emitKill, scoreKill } from '@/entities/enemies/killPop'
import type { DeathStyle } from '@/effects/deathStyles'
import { BOSS_PROJECTILE_PREFIX, e2eBoss, isE2E } from '@/testing/e2eState'
import { lobAt, lobSpent, passedCamera, type LobFlight } from './bossProjectile.hot'

/** What a boss throws: how it flies, what shooting it is worth, how it tumbles and what it does as it passes the rider. */
export interface BossProjectileKind {
  flight: LobFlight
  /** Points per kill and hit radius (the boss spec's `projectiles` entry carries the score and cap for the server). */
  score: number
  /** Its kill popup's label, why shooting it down counts. */
  label?: string
  radius: number
  deathStyle: DeathStyle
  /** Tumble rates (rad/s) about x and y: `base + perSlot * slot`, so no two tumble alike. */
  spin: { x: number; xPerSlot: number; y: number; yPerSlot: number }
  /** The camera's jolt as an unshot one passes. */
  passTrauma: readonly [number, number]
  /** Anything else as it passes, with the side it passed on. */
  onPass?: (side: 1 | -1) => void
}

interface Slot {
  id: string
  live: boolean
  age: number
  prevS: number
  /** Passes the camera on its right (+1) or left (−1). */
  side: 1 | -1
  from: THREE.Vector3
  pos: THREE.Vector3
}

const _cam = new THREE.Vector3()
const _right = new THREE.Vector3()
const _up = new THREE.Vector3()
const _to = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _one = new THREE.Vector3(1, 1, 1)

/**
 * A boss's projectiles (#1180): a pool of `kind.flight.pool` slots drawn by one InstancedMesh (`ref`, `count` 0), each a
 * `boss-projectile:` collision target while it flies (a bonus kill, which the server's limits count) and listed to the
 * e2e hook. `launch` throws one from an object's world position, `step` flies them all, once a frame. `kind` is a
 * module constant.
 */
export function useBossProjectiles(id: string, kind: BossProjectileKind) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const api = useMemo(() => {
    const { flight, spin } = kind
    const slots = Array.from({ length: flight.pool }, (_, i): Slot => ({
      id: `${BOSS_PROJECTILE_PREFIX}${id}:${i}`,
      live: false,
      age: 0,
      prevS: 0,
      side: 1,
      from: new THREE.Vector3(),
      pos: new THREE.Vector3(),
    }))

    const lay = () => {
      const mesh = ref.current
      if (!mesh) return
      let n = 0
      for (let i = 0; i < slots.length; i++) {
        const b = slots[i]
        if (!b.live) continue
        _q.setFromEuler(_e.set(b.age * (spin.x + i * spin.xPerSlot), b.age * (spin.y + i * spin.yPerSlot), 0))
        mesh.setMatrixAt(n++, _m.compose(b.pos, _q, _one))
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    }

    const drop = (b: Slot) => {
      b.live = false
      unregisterCollisionTarget(b.id)
    }

    const shoot = (b: Slot) => {
      if (!b.live) return
      drop(b)
      // A normal kill with no pop: it vanishes on the hit.
      scoreKill(kind.score)
      emitKill(b.pos.clone(), kind.score, kind.deathStyle, kind.label ? { label: kind.label } : undefined)
      lay()
    }

    return {
      ref,
      slots,
      drop,
      /** Throws one from `from` to pass the rider on `side`; false when all are in the air. */
      launch(from: THREE.Object3D, side: 1 | -1): boolean {
        const b = slots.find((s) => !s.live)
        if (!b) return false
        from.getWorldPosition(b.from)
        b.pos.copy(b.from)
        b.live = true
        b.age = 0
        b.prevS = 0
        b.side = side
        registerCollisionTarget({
          id: b.id,
          getPosition: () => b.pos,
          radiusSq: kind.radius * kind.radius,
          onHit: () => shoot(b),
        })
        return true
      },
      /** Aimed beside where the camera is now, not where it was at the throw, so each one passes the rider. */
      step(dt: number, camera: THREE.Camera) {
        camera.getWorldPosition(_cam)
        _right.setFromMatrixColumn(camera.matrixWorld, 0)
        _up.setFromMatrixColumn(camera.matrixWorld, 1)
        for (const b of slots) {
          if (!b.live) continue
          b.age += dt
          const s = b.age / flight.flightS
          _to.copy(_cam).addScaledVector(_right, b.side * flight.side).addScaledVector(_up, -flight.drop)
          lobAt(b.pos, b.from, _to, s, flight.arc)
          if (passedCamera(b.prevS, s)) {
            eventBus.emit(CAMERA_TRAUMA_EVENT, kind.passTrauma[0], kind.passTrauma[1])
            kind.onPass?.(b.side)
          }
          b.prevS = s
          if (lobSpent(flight, s)) drop(b)
        }
        lay()
      },
    }
  }, [id, kind])

  useEffect(() => {
    const { slots, drop } = api
    if (isE2E) e2eBoss.projectiles = () => slots.filter((b) => b.live).map((b) => b.pos)
    return () => {
      for (const b of slots) if (b.live) drop(b)
      if (isE2E) e2eBoss.projectiles = null
    }
  }, [api])

  return api
}
