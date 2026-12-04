import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { sfx } from '@/audio/sfx'
import { eventBus } from '@/core/EventBus'
import { gameTime } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { rideProgress } from '@/track/rideProgress.hot'
import { e2eBridge, e2eLevelTime, isE2E } from '@/testing/e2eState'
import type { Vec3 } from '@/utils/vec3'
import { JUNGLE_LEVEL_TRACK } from './jungleLevel'
import {
  ANCHOR_ROPES, CUT_LOOSE, ROPE_BRIDGE, SWING, deckPoint, deckSlope, postFoot, restPose, ropesOpen, ropeWrap, swingBridge,
} from './ropeBridge'
import { BRIDGE } from './ropeBridge.hot'

/** The jump's booster: the cut's window closes as the car is launched over the gap beside the bridge. */
const BOOST_FROM = JUNGLE_LEVEL_TRACK.mechanics?.find((m) => m.kind === 'jumpGap')?.boostFrom ?? 1
const SIDES = [-1, 1] as const
const LIFTS = [0, ROPE_BRIDGE.rail] as const
const ROPE_ID = (side: number) => `rope-bridge-${side < 0 ? 'west' : 'east'}`

const { planks: PLANKS, rail: RAIL, halfWidth: HALF, postHeight: POST } = ROPE_BRIDGE
/** Rope segments: the hand ropes and the deck's edge ropes, a segment a plank each, then a suspender every third plank a side, then the near ties (one a side, to the posts). */
const SUSPENDERS = Math.floor(PLANKS / 3)
const ROPES = 4 * PLANKS + 2 * SUSPENDERS + 2
const TIE = 4 * PLANKS + 2 * SUSPENDERS
/** Game seconds after the cut the swing stops moving enough to redraw. */
const SETTLED_S = SWING.dropS + 5
const WRAP_LOOK = { rope: 0xd8b878, glint: 0.9 } as const

const _a: Vec3 = { x: 0, y: 0, z: 0 }
const _b: Vec3 = { x: 0, y: 0, z: 0 }
const _dir = new THREE.Vector3()
const _z = new THREE.Vector3(0, 0, 1)
const _o = new THREE.Object3D()

/** Rope segment `i` from `a` to `b`: a unit box along +z stretched between them. */
function setSegment(mesh: THREE.InstancedMesh, i: number, a: Vec3, b: Vec3, hidden = false): void {
  _dir.set(b.x - a.x, b.y - a.y, b.z - a.z)
  const length = _dir.length()
  _o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  _o.quaternion.setFromUnitVectors(_z, _dir.divideScalar(length || 1))
  _o.scale.set(1, 1, hidden ? 0 : length)
  _o.updateMatrix()
  mesh.setMatrixAt(i, _o.matrix)
}

/** The four carved posts, two on each rim, as one geometry, their feet sunk into the ground. */
function postsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const side of SIDES) {
    const near = postFoot(side, { x: 0, y: 0, z: 0 })
    for (const [x, y, z] of [[near.x, near.y, near.z], [near.x, ROPE_BRIDGE.far.y, ROPE_BRIDGE.far.z + 10]]) {
      parts.push(new THREE.CylinderGeometry(3.2, 4.2, POST + 24, 7).translate(x, y + (POST - 24) / 2, z))
      // A carved cap: the jungle's temple stone, a squat knob over the rope.
      parts.push(new THREE.CylinderGeometry(5.5, 4, 6, 7).translate(x, y + POST + 3, z))
    }
  }
  const merged = mergeGeometries(parts)
  for (const p of parts) p.dispose()
  return merged
}

/**
 * Level 8's rope bridge (#1417, `ropeBridge.ts`): the planks, the ropes and the posts across the ravine beside the jump.
 * While a pack is on it and the jump is still ahead, each near post's frayed wrap is a target (glinting); shoot both and the
 * bridge lets go, "Cut Loose!", and swings down into the gorge from the far rim, its riders (`TempleSpider`) falling off it.
 */
export default function RopeBridge() {
  const runId = useGameStore((s) => s.runId)
  const planks = useRef<THREE.InstancedMesh>(null)
  const ropes = useRef<THREE.InstancedMesh>(null)
  const wraps = useRef<(THREE.Mesh | null)[]>([null, null])
  const cut = useRef([false, false])
  const armed = useRef([false, false])
  /** The pose last drawn: -1 forces a redraw. */
  const drawnAge = useRef(-1)

  const assets = useMemo(() => {
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a5432, roughness: 0.9, flatShading: true })
    const rope = new THREE.MeshStandardMaterial({ color: 0xa58a5c, roughness: 1 })
    return {
      plank: new THREE.BoxGeometry(2 * HALF, 1.6, (ROPE_BRIDGE.far.z - ROPE_BRIDGE.near.z) / PLANKS * 0.72),
      segment: new THREE.BoxGeometry(1.3, 1.3, 1),
      posts: postsGeometry(),
      wrap: new THREE.CylinderGeometry(5.2, 5.2, 6, 9),
      wood,
      rope,
      wrapMaterial: new THREE.MeshStandardMaterial({ color: WRAP_LOOK.rope, roughness: 0.8, emissive: WRAP_LOOK.rope, emissiveIntensity: 0 }),
    }
  }, [])
  useEffect(
    () => () => {
      for (const geometry of [assets.plank, assets.segment, assets.posts, assets.wrap]) geometry.dispose()
      for (const material of [assets.wood, assets.rope, assets.wrapMaterial]) material.dispose()
    },
    [assets],
  )
  const wrapAt = useMemo(() => SIDES.map((side) => {
    const p = ropeWrap(side, { x: 0, y: 0, z: 0 })
    return new THREE.Vector3(p.x, p.y, p.z)
  }), [])

  const pose = useRef(restPose()).current

  /** The ropes' targets, one a side: cutting the second lets the bridge go. */
  const disarm = (i: number) => {
    armed.current[i] = false
    unregisterCollisionTarget(ROPE_ID(SIDES[i]))
  }
  const arm = (i: number) => {
    armed.current[i] = true
    registerCollisionTarget({
      id: ROPE_ID(SIDES[i]),
      kind: 'prop',
      getPosition: () => wrapAt[i],
      radiusSq: ROPE_BRIDGE.ropeHitRadius ** 2,
      onHit: () => {
        if (!armed.current[i]) return
        disarm(i)
        cut.current[i] = true
        BRIDGE.cuts += 1
        if (isE2E) e2eBridge.cuts = BRIDGE.cuts
        const wrap = wraps.current[i]
        if (wrap) wrap.visible = false
        drawnAge.current = -1
        sfx().trackSwitch()
        if (BRIDGE.cuts < ANCHOR_ROPES) return
        BRIDGE.cutAt = gameTime()
        if (isE2E) e2eBridge.cutAt = e2eLevelTime
        sfx().starChime(1)
        eventBus.emit('wave:announce', CUT_LOOSE)
      },
    })
  }

  useEffect(() => {
    Object.assign(BRIDGE, { boarded: false, cuts: 0, cutAt: -1, closedAt: -1 })
    cut.current = [false, false]
    drawnAge.current = -1
    for (const wrap of wraps.current) if (wrap) wrap.visible = true
    if (isE2E) Object.assign(e2eBridge, { mounted: true, cuts: 0, cutAt: null, fell: 0, escaped: 0 })
    return () => {
      for (let i = 0; i < SIDES.length; i++) disarm(i)
      if (isE2E) e2eBridge.mounted = false
    }
  }, [runId])

  useFrame(() => {
    const open = BRIDGE.boarded && BRIDGE.cutAt < 0 && ropesOpen(rideProgress(), BOOST_FROM)
    for (let i = 0; i < SIDES.length; i++) {
      if (open && !armed.current[i] && !cut.current[i]) arm(i)
      else if (!open && armed.current[i]) disarm(i)
    }
    if (BRIDGE.boarded && BRIDGE.cutAt < 0 && BRIDGE.closedAt < 0 && rideProgress() >= BOOST_FROM) BRIDGE.closedAt = gameTime()
    // The wraps glint every ~2.5 s while they can be cut.
    assets.wrapMaterial.emissiveIntensity = open ? WRAP_LOOK.glint * Math.max(0, Math.sin(gameTime() * 2.5)) ** 8 : 0

    const age = BRIDGE.cutAt < 0 ? 0 : Math.min(gameTime() - BRIDGE.cutAt, SETTLED_S)
    if (age === drawnAge.current || !planks.current || !ropes.current) return
    drawnAge.current = age
    swingBridge(BRIDGE.cutAt < 0 ? -1 : age, pose)
    for (let i = 0; i < PLANKS; i++) {
      const u = (i + 0.5) / PLANKS
      deckPoint(pose, u, 0, -0.8, _a)
      _o.position.set(_a.x, _a.y, _a.z)
      _o.rotation.set(-deckSlope(pose, u), 0, 0)
      _o.scale.set(1, 1, 1)
      _o.updateMatrix()
      planks.current.setMatrixAt(i, _o.matrix)
    }
    let n = 0
    for (const side of SIDES) {
      for (const lift of LIFTS) {
        for (let i = 0; i < PLANKS; i++) {
          deckPoint(pose, i / PLANKS, side, lift, _a)
          deckPoint(pose, (i + 1) / PLANKS, side, lift, _b)
          setSegment(ropes.current, n++, _a, _b)
        }
      }
    }
    for (const side of SIDES) {
      for (let i = 0; i < SUSPENDERS; i++) {
        const u = (3 * i + 1.5) / PLANKS
        setSegment(ropes.current, n++, deckPoint(pose, u, side, 0, _a), deckPoint(pose, u, side, RAIL, _b))
      }
    }
    for (let i = 0; i < SIDES.length; i++) {
      deckPoint(pose, 0, SIDES[i], RAIL, _b)
      setSegment(ropes.current, TIE + i, ropeWrap(SIDES[i], _a), _b, cut.current[i])
    }
    planks.current.instanceMatrix.needsUpdate = true
    ropes.current.instanceMatrix.needsUpdate = true
  })

  return (
    <group name="rope-bridge">
      <instancedMesh ref={planks} args={[assets.plank, assets.wood, PLANKS]} frustumCulled={false} />
      <instancedMesh ref={ropes} args={[assets.segment, assets.rope, ROPES]} frustumCulled={false} />
      <mesh geometry={assets.posts} material={assets.wood} />
      {SIDES.map((side, i) => (
        <mesh
          key={side}
          ref={(m) => {
            wraps.current[i] = m
          }}
          geometry={assets.wrap}
          material={assets.wrapMaterial}
          position={wrapAt[i]}
        />
      ))}
    </group>
  )
}
