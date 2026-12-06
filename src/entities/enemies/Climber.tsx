import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import {
  CLIMBER_ARM_GEO, CLIMBER_BODY_GEO, CLIMBER_HIP, CLIMBER_LEGS_GEO, CLIMBER_MARKER_DANGER_MAT, CLIMBER_MARKER_GEO, CLIMBER_MARKER_MAT,
  CLIMBER_MARKER_Y, CLIMBER_MAT, CLIMBER_ROPE_GEO, CLIMBER_ROPE_MAT, CLIMBER_SHOULDER,
} from './gymEnemyAssets'
import { newWhipperPose, whipperOver, whipperPose } from './whipperMotion.hot'
import { registerClimber, unregisterClimber, type BelayClimber } from '@/combat/belayBoard'
import { climbRoute, newClimbPose } from './climbMotion'
import { climbPose, lowerPose } from './climbMotion.hot'
import { unregisterCollisionTarget } from '@/combat/CollisionManager'
import { FIRE_ALARM } from '@/levels/environments/biomes/gym/fireAlarm.hot'
import { useGameStore } from '@/store/useGameStore'
import { WALL_STANDOFF, freeWallSlot, wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { hashString } from '@/utils/rng'

const CLIMBER_SCALE = 8
/** Belay duty (#1391): inside this much of the screen (NDC) the climber is in view, and a pest may go for them. */
const IN_VIEW_NDC = 0.9
const _ndc = new THREE.Vector3()
/** An arm hangs along -y at rest; low on the wall it is out to the side at chest height, at full reach overhead. */
const ARM_LOW = { pitch: -1.3, splay: 0.7 }
const ARM_HIGH = { pitch: -2.95, splay: 0.35 }

function setArm(arm: THREE.Object3D | null, reach: number, side: 1 | -1) {
  if (!arm) return
  arm.rotation.x = ARM_LOW.pitch + (ARM_HIGH.pitch - ARM_LOW.pitch) * reach
  arm.rotation.z = side * (ARM_LOW.splay + (ARM_HIGH.splay - ARM_LOW.splay) * reach)
}
const LEG_ROLL = 0.22
const LEG_PITCH = -0.25
/** A bystander climbs at a calm pace, so it stays on the wall long enough (~15 s) to be seen and spared. */
const BYSTANDER_PACE = 0.5
/** The friend marker bobs over the helmet. */
const MARKER_BOB = { amplitude: 0.25, rate: 3.5 }
/** Belay duty (#1391): the marker blinks amber this many times a second while a pest closes in. */
const DANGER_BLINK_HZ = 4
/** Saved, it waves its right arm overhead for this long. */
const WAVE = { seconds: 1.6, rate: 14, sway: 0.4 }

/**
 * A toy climber figurine (#453), a bystander (#518): enters at the foot of its wall (no fly-in) and climbs `climbMotion.ts`'s route.
 * On belay duty (#1391, `combat/belayBoard.ts`) its chevron blinks amber while a pest closes in; saved, it waves; reached, it
 * peels off onto its rope (`whipperMotion.hot.ts`), hangs there and is lowered off. At the fire alarm (#1392) it lowers off and
 * leaves, no longer a bystander to spare nor a climber to hunt.
 */
export default function Climber(props: EnemyProps) {
  const { id, spawnPosition, bystander } = props
  const pace = bystander ? BYSTANDER_PACE : 1
  // Mount-time only, like EnemyBase's start.
  const [slot] = useState(() => props.wall ?? freeWallSlot(spawnPosition, WALL_STANDOFF))
  const route = useMemo(() => climbRoute(slot, slot.wall, slot.seed || hashString(id)), [slot, id])
  const normal = useMemo(() => wallNormal(slot.wall), [slot])
  // Faces into the wall: its +z along -normal, its +y up the wall.
  const facing = useMemo(() => {
    const { right, up } = slot.wall
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(-right.x, -right.y, -right.z),
      new THREE.Vector3(up.x, up.y, up.z),
      new THREE.Vector3(-normal.x, -normal.y, -normal.z),
    )
    return new THREE.Quaternion().setFromRotationMatrix(basis)
  }, [slot, normal])
  const pose = useRef(newClimbPose()).current
  const startedAt = useRef<number | null>(null)
  /** The height and game second it began lowering off at the fire alarm (NaN until then). */
  const lowerFrom = useRef(0)
  const lowerAt = useRef(Number.NaN)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const legs = useRef<THREE.Group>(null)
  const marker = useRef<THREE.Mesh>(null)
  const swing = useRef<THREE.Group>(null)
  const rope = useRef<THREE.Mesh>(null)
  const belay = useRef<BelayClimber | null>(null)
  const fall = useRef(newWhipperPose()).current
  const letGo = useRef(new THREE.Vector3()).current
  const camera = useThree((st) => st.camera)
  useEffect(() => {
    if (!bystander) return
    const c = registerClimber(id, slot.wall)
    belay.current = c
    return () => {
      unregisterClimber(c)
      belay.current = null
    }
  }, [bystander, id, slot])

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number) => {
      const c = belay.current
      if (marker.current) {
        marker.current.position.y = CLIMBER_MARKER_Y + Math.sin(time * MARKER_BOB.rate) * MARKER_BOB.amplitude
        marker.current.material = c?.danger && Math.floor(time * DANGER_BLINK_HZ * 2) % 2 === 0 ? CLIMBER_MARKER_DANGER_MAT : CLIMBER_MARKER_MAT
      }
      if (c && c.whippedAt >= 0) {
        // Hangs on its rope, arms up on it, until it is lowered off and leaves.
        if (whipperOver(time - c.whippedAt)) return 'escaped' as const
        if (!rope.current?.visible) letGo.copy(mesh.position)
        whipperPose(time - c.whippedAt, fall)
        const { up, right } = slot.wall
        mesh.position.set(
          letGo.x + up.x * fall.up + right.x * fall.right + normal.x * fall.out,
          letGo.y + up.y * fall.up + right.y * fall.right + normal.y * fall.out,
          letGo.z + up.z * fall.up + right.z * fall.right + normal.z * fall.out,
        )
        if (swing.current) swing.current.rotation.z = -fall.angle
        if (rope.current) {
          rope.current.visible = true
          rope.current.scale.y = fall.rope / CLIMBER_SCALE
        }
        setArm(leftArm.current, 1, 1)
        setArm(rightArm.current, 1, -1)
        if (legs.current) legs.current.rotation.z = 0
        c.x = mesh.position.x
        c.y = mesh.position.y
        c.z = mesh.position.z
        return
      }
      startedAt.current ??= time
      if (Number.isNaN(lowerAt.current) && time + useGameStore.getState().runStartAt >= FIRE_ALARM.at) {
        lowerFrom.current = pose.v
        lowerAt.current = time
        unregisterCollisionTarget(id)
        // Off the wall: no pest hunts it now (#1391).
        if (c) unregisterClimber(c)
        belay.current = null
      }
      if (!Number.isNaN(lowerAt.current)) lowerPose(pose.u, lowerFrom.current, time - lowerAt.current, pose)
      else climbPose(route, (time - startedAt.current) * pace, pose)
      if (pose.escaped) return 'escaped' as const
      wallPoint(slot.wall, pose.u, pose.v, WALL_STANDOFF, mesh.position, normal)
      setArm(leftArm.current, pose.arms[0], 1)
      setArm(rightArm.current, pose.arms[1], -1)
      if (legs.current) legs.current.rotation.z = pose.legs * LEG_ROLL
      if (!c || !Number.isNaN(lowerAt.current)) return
      const waved = time - c.savedAt
      if (c.savedAt >= 0 && waved < WAVE.seconds && rightArm.current) {
        setArm(rightArm.current, 1, -1)
        rightArm.current.rotation.z -= Math.sin(waved * WAVE.rate) * WAVE.sway
      }
      // Free to be hunted once it is on the wall, by a pest only while the rider can see it.
      if (c.y < -9000) c.free = true
      _ndc.copy(mesh.position).project(camera)
      c.inView = _ndc.z < 1 && Math.abs(_ndc.x) < IN_VIEW_NDC && Math.abs(_ndc.y) < IN_VIEW_NDC
      c.x = mesh.position.x
      c.y = mesh.position.y
      c.z = mesh.position.z
    },
    [route, pose, slot, normal, pace, fall, letGo, camera, id],
  )

  const [sx, sy, sz] = CLIMBER_SHOULDER
  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group quaternion={facing} scale={CLIMBER_SCALE}>
        <group ref={swing}>
          <mesh geometry={CLIMBER_BODY_GEO} material={CLIMBER_MAT} />
          <group ref={leftArm} position={[sx, sy, sz]} rotation={[ARM_LOW.pitch, 0, ARM_LOW.splay]}>
            <mesh geometry={CLIMBER_ARM_GEO} material={CLIMBER_MAT} />
          </group>
          <group ref={rightArm} position={[-sx, sy, sz]} rotation={[ARM_LOW.pitch, 0, -ARM_LOW.splay]}>
            <mesh geometry={CLIMBER_ARM_GEO} material={CLIMBER_MAT} />
          </group>
          <group ref={legs} position={CLIMBER_HIP} rotation={[LEG_PITCH, 0, 0]}>
            <mesh geometry={CLIMBER_LEGS_GEO} material={CLIMBER_MAT} />
          </group>
          <mesh ref={marker} geometry={CLIMBER_MARKER_GEO} material={CLIMBER_MARKER_MAT} position={[0, CLIMBER_MARKER_Y, -0.4]} scale={1.4} />
          <mesh ref={rope} geometry={CLIMBER_ROPE_GEO} material={CLIMBER_ROPE_MAT} visible={false} />
        </group>
      </group>
    </EnemyBase>
  )
}
