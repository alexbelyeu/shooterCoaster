import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { registerCollisionTarget, unregisterCollisionTarget } from '@/combat/CollisionManager'
import { sfx } from '@/audio/sfx'
import { gameTime } from '@/core/gameClock'
import { useGameStore } from '@/store/useGameStore'
import { rideProgress } from '@/track/rideProgress.hot'
import { e2eBridge, e2eLevelTime, isE2E } from '@/testing/e2eState'
import type { Vec3 } from '@/utils/vec3'
import type { MechanicProps } from '@/levels/levelMechanics'
import { BRIDGE_WOOD } from './jungleProps'
import {
  ANCHOR_ROPES, ROPE_BRIDGE, SWING, deckPoint, deckSlope, restPose, ropeWrap, swingBridge,
} from './ropeBridge'
import { BRIDGE, ropesArmed } from './ropeBridge.hot'

const SIDES = [-1, 1] as const
const LIFTS = [0, ROPE_BRIDGE.rail] as const
const ROPE_ID = (side: number) => `rope-bridge-${side < 0 ? 'west' : 'east'}`

const { planks: PLANKS, rail: RAIL, halfWidth: HALF } = ROPE_BRIDGE
/** Rope segments: the hand ropes and the deck's edge ropes, a segment a plank each, then a suspender every third plank a side, then the near ties (one a side, to the posts). */
const SUSPENDERS = Math.floor(PLANKS / 3)
const ROPES = 4 * PLANKS + 2 * SUSPENDERS + 2
/** The one instanced mesh's slots: the planks, the rope segments (the near ties last), then the two wraps. */
const ROPE0 = PLANKS
const TIE = ROPE0 + 4 * PLANKS + 2 * SUSPENDERS
const WRAP0 = ROPE0 + ROPES
const PARTS = WRAP0 + SIDES.length
const PLANK_SIZE = new THREE.Vector3(2 * HALF, 1.6, ((ROPE_BRIDGE.far.z - ROPE_BRIDGE.near.z) / PLANKS) * 0.72)
const ROPE_THICK = 1.3
const WRAP_SIZE = new THREE.Vector3(10.4, 6, 10.4)
/** Game seconds after the cut the swing stops moving enough to redraw. */
const SETTLED_S = SWING.dropS + 5
/** The wraps' rope, and how much brighter it flashes at the top of a glint. */
const WRAP_LOOK = { rope: 0xd8b878, glint: 2.7 } as const
const ROPE_COLOR = 0xa58a5c

const _a: Vec3 = { x: 0, y: 0, z: 0 }
const _b: Vec3 = { x: 0, y: 0, z: 0 }
const _dir = new THREE.Vector3()
const _z = new THREE.Vector3(0, 0, 1)
const _o = new THREE.Object3D()
const _wrapColor = new THREE.Color()

/** Rope segment `i` from `a` to `b`: the unit box stretched along +z between them. */
function setSegment(mesh: THREE.InstancedMesh, i: number, a: Vec3, b: Vec3, hidden = false): void {
  _dir.set(b.x - a.x, b.y - a.y, b.z - a.z)
  const length = _dir.length()
  _o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  _o.quaternion.setFromUnitVectors(_z, _dir.divideScalar(length || 1))
  _o.scale.set(ROPE_THICK, ROPE_THICK, hidden ? 0 : length)
  _o.updateMatrix()
  mesh.setMatrixAt(i, _o.matrix)
}

/**
 * Level 8's rope bridge (#1417, `ropeBridge.ts`, the `ropeBridge` mechanic): the planks and the ropes across the ravine beside
 * the jump, one instanced box with a colour each (the posts are static, in the temple's stone mesh: `bridgePostsGeometry`).
 * While a pack is on it and the jump is still ahead, each near post's frayed wrap is a target (glinting); shoot both and the
 * bridge lets go, "Cut Loose!", and swings down into the gorge from the far rim, its riders (`TempleSpider`) falling off it.
 * The cut's window closes at the jump's booster (track fraction), as the car is launched over the gap beside the bridge.
 */
export default function RopeBridge({ trackParams }: Pick<MechanicProps<true>, 'trackParams'>) {
  const closeT = useMemo(() => {
    const jump = trackParams.mechanics?.find((m) => m.kind === 'jumpGap')
    if (!jump) throw new Error("the rope bridge needs the track's jump, whose booster closes the cut")
    return jump.boostFrom
  }, [trackParams])
  const runId = useGameStore((s) => s.runId)
  const parts = useRef<THREE.InstancedMesh>(null)
  const cut = useRef([false, false])
  const armed = useRef([false, false])
  /** The pose last drawn: -1 forces a redraw. */
  const drawnAge = useRef(-1)
  /** The wraps' glint last painted. */
  const glinted = useRef(-1)

  const assets = useMemo(
    () => ({ box: new THREE.BoxGeometry(1, 1, 1), material: new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }) }),
    [],
  )
  // Before the first frame draws, so the material compiles once, with its instance colours.
  useLayoutEffect(() => {
    const mesh = parts.current
    if (mesh) {
      const color = new THREE.Color(BRIDGE_WOOD)
      for (let i = 0; i < PARTS; i++) {
        if (i === ROPE0) color.set(ROPE_COLOR)
        if (i === WRAP0) color.set(WRAP_LOOK.rope)
        mesh.setColorAt(i, color)
      }
    }
    return () => {
      assets.box.dispose()
      assets.material.dispose()
    }
  }, [assets])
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
        drawnAge.current = -1
        sfx().trackSwitch()
        if (BRIDGE.cuts < ANCHOR_ROPES) return
        BRIDGE.cutAt = gameTime()
        if (isE2E) e2eBridge.cutAt = e2eLevelTime
        sfx().starChime(1)
      },
    })
  }

  useEffect(() => {
    // `aboard` is the riders' own: each that boards leaves again, at the latest as it unmounts.
    Object.assign(BRIDGE, { cuts: 0, cutAt: -1, closedAt: -1 })
    cut.current = [false, false]
    drawnAge.current = -1
    if (isE2E) Object.assign(e2eBridge, { mounted: true, cuts: 0, cutAt: null, fell: 0, escaped: 0 })
    return () => {
      for (let i = 0; i < SIDES.length; i++) disarm(i)
      if (isE2E) e2eBridge.mounted = false
    }
  }, [runId])

  useFrame(() => {
    const open = ropesArmed(rideProgress(), closeT)
    for (let i = 0; i < SIDES.length; i++) {
      if (open && !armed.current[i] && !cut.current[i]) arm(i)
      else if (!open && armed.current[i]) disarm(i)
    }
    if (BRIDGE.aboard > 0 && BRIDGE.cutAt < 0 && BRIDGE.closedAt < 0 && rideProgress() >= closeT) BRIDGE.closedAt = gameTime()
    const mesh = parts.current
    if (!mesh) return
    // The wraps glint every ~2.5 s while they can be cut.
    const glint = open ? WRAP_LOOK.glint * Math.max(0, Math.sin(gameTime() * 2.5)) ** 8 : 0
    if (glint !== glinted.current && mesh.instanceColor) {
      glinted.current = glint
      _wrapColor.set(WRAP_LOOK.rope).multiplyScalar(1 + glint)
      for (let i = 0; i < SIDES.length; i++) mesh.setColorAt(WRAP0 + i, _wrapColor)
      mesh.instanceColor.needsUpdate = true
    }

    const age = BRIDGE.cutAt < 0 ? 0 : Math.min(gameTime() - BRIDGE.cutAt, SETTLED_S)
    if (age === drawnAge.current) return
    drawnAge.current = age
    swingBridge(BRIDGE.cutAt < 0 ? -1 : age, pose)
    for (let i = 0; i < PLANKS; i++) {
      const u = (i + 0.5) / PLANKS
      deckPoint(pose, u, 0, -0.8, _a)
      _o.position.set(_a.x, _a.y, _a.z)
      _o.rotation.set(-deckSlope(pose, u), 0, 0)
      _o.scale.copy(PLANK_SIZE)
      _o.updateMatrix()
      mesh.setMatrixAt(i, _o.matrix)
    }
    let n = ROPE0
    for (const side of SIDES) {
      for (const lift of LIFTS) {
        for (let i = 0; i < PLANKS; i++) {
          deckPoint(pose, i / PLANKS, side, lift, _a)
          deckPoint(pose, (i + 1) / PLANKS, side, lift, _b)
          setSegment(mesh, n++, _a, _b)
        }
      }
    }
    for (const side of SIDES) {
      for (let i = 0; i < SUSPENDERS; i++) {
        const u = (3 * i + 1.5) / PLANKS
        setSegment(mesh, n++, deckPoint(pose, u, side, 0, _a), deckPoint(pose, u, side, RAIL, _b))
      }
    }
    for (let i = 0; i < SIDES.length; i++) {
      deckPoint(pose, 0, SIDES[i], RAIL, _b)
      setSegment(mesh, TIE + i, ropeWrap(SIDES[i], _a), _b, cut.current[i])
      // A cut wrap is gone with its rope.
      _o.position.copy(wrapAt[i])
      _o.rotation.set(0, 0, 0)
      _o.scale.copy(WRAP_SIZE).multiplyScalar(cut.current[i] ? 0 : 1)
      _o.updateMatrix()
      mesh.setMatrixAt(WRAP0 + i, _o.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={parts} name="rope-bridge" args={[assets.box, assets.material, PARTS]} frustumCulled={false} />
}
