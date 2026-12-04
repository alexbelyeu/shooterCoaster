import { useCallback, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import {
  CLIMBER_ARM_GEO, CLIMBER_BODY_GEO, CLIMBER_HIP, CLIMBER_LEGS_GEO, CLIMBER_MARKER_GEO, CLIMBER_MARKER_MAT, CLIMBER_MARKER_Y, CLIMBER_MAT,
  CLIMBER_SHOULDER,
} from './gymEnemyAssets'
import { climbRoute, newClimbPose } from './climbMotion'
import { climbPose, lowerPose } from './climbMotion.hot'
import { unregisterCollisionTarget } from '@/combat/CollisionManager'
import { FIRE_ALARM } from '@/levels/environments/biomes/gym/fireAlarm.hot'
import { useGameStore } from '@/store/useGameStore'
import { WALL_STANDOFF, freeWallSlot, wallNormal, wallPoint } from '@/entities/spawning/enemyPlacement'
import { hashString } from '@/utils/rng'

const CLIMBER_SCALE = 8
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

/**
 * A toy climber figurine (#453), a bystander (#518): enters at the foot of its wall (no fly-in) and climbs `climbMotion.ts`'s
 * route. At the fire alarm (#1392) it lowers off and leaves, no longer a bystander to spare.
 */
export default function Climber(props: EnemyProps) {
  const { id, spawnPosition } = props
  const pace = props.bystander ? BYSTANDER_PACE : 1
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

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number) => {
      startedAt.current ??= time
      if (Number.isNaN(lowerAt.current) && time + useGameStore.getState().runStartAt >= FIRE_ALARM.at) {
        lowerFrom.current = pose.v
        lowerAt.current = time
        unregisterCollisionTarget(id)
      }
      if (!Number.isNaN(lowerAt.current)) lowerPose(pose.u, lowerFrom.current, time - lowerAt.current, pose)
      else climbPose(route, (time - startedAt.current) * pace, pose)
      if (pose.escaped) return 'escaped' as const
      wallPoint(slot.wall, pose.u, pose.v, WALL_STANDOFF, mesh.position, normal)
      setArm(leftArm.current, pose.arms[0], 1)
      setArm(rightArm.current, pose.arms[1], -1)
      if (legs.current) legs.current.rotation.z = pose.legs * LEG_ROLL
      if (marker.current) marker.current.position.y = CLIMBER_MARKER_Y + Math.sin(time * MARKER_BOB.rate) * MARKER_BOB.amplitude
    },
    [route, pose, slot, normal, pace, id],
  )

  const [sx, sy, sz] = CLIMBER_SHOULDER
  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group quaternion={facing} scale={CLIMBER_SCALE}>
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
      </group>
    </EnemyBase>
  )
}
