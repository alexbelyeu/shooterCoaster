import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { WEAPONS, type PickupWeaponId, type SharedGunId, type WorldGunId } from '@/combat/weapons/weaponTypes'
import { houseRule, useGameStore } from '@/store/useGameStore'
import { gameClockStep } from '@/core/gameClock'
import { sfx } from '@/audio/sfx'
import { e2ePickups, isE2E } from '@/testing/e2eState'
import {
  PICKUP_BOB, PICKUP_GEM_RADIUS, PICKUP_HIT_RADIUS, PICKUP_RING_RADIUS, PICKUP_RING_TUBE, placePickups,
} from './pickupPlacement'

const SPIN_PER_S = 1.2
const BOB_PER_S = 2.2
const POP_S = 0.3
/** Above the bloom threshold, so the pickup glows. */
const GLOW = 1.8
const PARKED_Y = -9999

interface PickupsProps {
  levelId: string
  ids?: readonly SharedGunId[]
  /** The world's own (`World.gun`). */
  gun?: WorldGunId
  pointAt: (t: number) => THREE.Vector3
  trackScale: number
}

export interface LivePickup {
  id: PickupWeaponId
  t: number
  home: THREE.Vector3
  position: THREE.Vector3
  targetId: string
  /** Seconds since it was shot; -1 while it floats. */
  popAge: number
}

function buildPickupGeometry(scale: number): THREE.BufferGeometry {
  const gem = new THREE.OctahedronGeometry(PICKUP_GEM_RADIUS * scale)
  gem.scale(0.8, 1.25, 0.8)
  const ring = new THREE.TorusGeometry(PICKUP_RING_RADIUS * scale, PICKUP_RING_TUBE * scale, 6, 28).toNonIndexed()
  // Alternating facet shades read as a cut stone without lighting.
  const shade = (g: THREE.BufferGeometry, perFace: (face: number) => number) => {
    const n = g.getAttribute('position').count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.fill(perFace(Math.floor(i / 3)), i * 3, i * 3 + 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  }
  shade(gem, (f) => (f % 2 ? 0.55 : 1))
  shade(ring, () => 1.25)
  for (const g of [gem, ring]) g.deleteAttribute('uv')
  const merged = mergeGeometries([gem, ring])
  gem.dispose()
  ring.dispose()
  return merged!
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _s = new THREE.Vector3()
const _c = new THREE.Color()
const _white = new THREE.Color(1, 1, 1)
const UP = new THREE.Vector3(0, 1, 0)

/** Weapon pickups (#185): one instanced draw call; a shot one pops and stays gone until the next run, and all of them stay away from a daily's house gun (#2417). */
export default function Pickups({ levelId, ids, gun, pointAt, trackScale }: PickupsProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const runId = useGameStore((s) => s.runId)
  const away = useGameStore((s) => houseRule(s.runMode)?.gun !== undefined)
  const geometry = useMemo(() => buildPickupGeometry(trackScale), [trackScale])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), [])
  const pickups = useMemo<LivePickup[]>(
    () =>
      placePickups(levelId, ids, pointAt, trackScale, gun).map(({ id, t, position }, i) => ({
        id,
        t,
        home: new THREE.Vector3(position.x, position.y, position.z),
        position: new THREE.Vector3(position.x, position.y, position.z),
        targetId: `pickup:${i}`,
        popAge: -1,
      })),
    [levelId, ids, gun, pointAt, trackScale],
  )
  const clock = useRef(0)
  const [gameStep] = useState(gameClockStep)

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  useEffect(() => {
    const mesh = meshRef.current
    pickups.forEach((p, i) => {
      p.popAge = away ? POP_S : -1
      p.position.copy(p.home)
      if (mesh) mesh.setColorAt(i, _c.set(WEAPONS[p.id].uiColor).multiplyScalar(GLOW))
      if (away) return
      registerCollisionTarget({
        id: p.targetId,
        kind: 'pickup',
        drawnBy: () => meshRef.current,
        getPosition: () => p.position,
        radiusSq: (PICKUP_HIT_RADIUS * trackScale) ** 2,
        onHit: () => {
          if (p.popAge >= 0) return
          p.popAge = 0
          unregisterCollisionTarget(p.targetId)
          useGameStore.getState().pickUpWeapon(p.id)
          sfx()[WEAPONS[p.id].sound === 'prize' ? 'prize' : 'pickup']()
        },
      })
    })
    if (mesh?.instanceColor) mesh.instanceColor.needsUpdate = true
    if (isE2E) e2ePickups.list = pickups
    return () => {
      for (const p of pickups) unregisterCollisionTarget(p.targetId)
      if (isE2E) e2ePickups.list = []
    }
  }, [pickups, runId, trackScale, away])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return
    // On the game clock (playing frames, slow-mo scaled), like the enemies: a pickup is a target, so on the frame's
    // delta its bob changed what the smoke's pacing run could shoot with the runner's frame rate (#1107).
    const dt = gameStep()
    clock.current += dt
    const t = clock.current
    let colorsChanged = false
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i]
      let scale = 1
      if (p.popAge >= 0) {
        p.popAge += dt
        const u = p.popAge / POP_S
        if (u >= 1) {
          p.position.y = PARKED_Y
          mesh.setMatrixAt(i, _m.makeScale(0, 0, 0))
          continue
        }
        scale = 1 + 1.4 * u
        mesh.setColorAt(i, _c.set(WEAPONS[p.id].uiColor).lerp(_white, u).multiplyScalar(GLOW * (1 - u)))
        colorsChanged = true
      } else {
        p.position.y = p.home.y + Math.sin(t * BOB_PER_S + i * 2.1) * PICKUP_BOB * trackScale
      }
      _q.setFromAxisAngle(UP, t * SPIN_PER_S + i)
      _s.setScalar(scale)
      mesh.setMatrixAt(i, _m.compose(p.position, _q, _s))
    }
    mesh.instanceMatrix.needsUpdate = true
    if (colorsChanged && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, pickups.length]}
      frustumCulled={false}
    />
  )
}
