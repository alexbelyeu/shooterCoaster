import { useCallback, useContext, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { useSlipAway } from './useSlipAway'
import { SNAPJAW, SNAPJAW_SINK, newSnapjawPose, snapjawPose } from './snapjawMotion.hot'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import { SNAPJAW_HINGE, SNAPJAW_LOWER_GEO, SNAPJAW_MAT, SNAPJAW_NECK, SNAPJAW_STALK_GEO, SNAPJAW_UPPER_GEO } from './jungleEnemyAssets'

const SNAPJAW_SCALE = 9
/** World units it stands under the undergrowth before it rears: its whole height. */
const BURIED = 90
/** Model units the head is thrown forward on a snap. */
const LUNGE = 1.1
/** World units its origin (what is aimed at and hit) stands over its root: about its middle, under the head. */
const CENTRE = 45

/**
 * Level 8's snapjaw (#1179): a carnivorous plant that rears up out of the undergrowth beside the track as its wave
 * arrives, sways, faces the car and snaps at it (`snapjawMotion.hot.ts`), and sinks back if not shot in time (`SNAPJAW_SINK`).
 */
export default function Snapjaw(props: EnemyProps) {
  const { phase } = useEnemyRandom(props.id, (rng) => ({ phase: rng() * SNAPJAW.cycle }))
  const heightFn = useContext(TerrainContext)
  const camera = useThree((s) => s.camera)
  const pose = useRef(newSnapjawPose()).current
  const startedAt = useRef<number | null>(null)
  const facing = useRef<THREE.Group>(null)
  const stalk = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const upper = useRef<THREE.Group>(null)
  const lower = useRef<THREE.Group>(null)
  const sink = useSlipAway(SNAPJAW_SINK)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      startedAt.current ??= time
      snapjawPose(time - startedAt.current, phase, pose)
      mesh.position.x = spawnPos.x
      mesh.position.z = spawnPos.z
      const sunk = sink(mesh.position, time)
      if (sunk < 0) return 'escaped'
      mesh.position.y = heightFn(spawnPos.x, spawnPos.z) + CENTRE - (1 - pose.rise) * BURIED - sunk
      if (stalk.current) stalk.current.rotation.z = pose.sway
      if (head.current) head.current.position.z = SNAPJAW_NECK[2] + pose.lunge * LUNGE
      if (upper.current) upper.current.rotation.x = -pose.jaw
      if (lower.current) lower.current.rotation.x = pose.jaw
    },
    [phase, heightFn, pose, sink],
  )

  // Turned to the car, so it is always the open mouth the rider sees.
  useFrame(() => {
    const model = facing.current
    const parent = model?.parent
    if (!model || !parent) return
    model.rotation.y = Math.atan2(camera.position.x - parent.position.x, camera.position.z - parent.position.z)
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group ref={facing} position-y={-CENTRE}>
        <group scale={SNAPJAW_SCALE}>
          <group ref={stalk}>
            <mesh geometry={SNAPJAW_STALK_GEO} material={SNAPJAW_MAT} />
            <group ref={head} position={SNAPJAW_NECK}>
              <group position={SNAPJAW_HINGE}>
                <group ref={upper}>
                  <mesh geometry={SNAPJAW_UPPER_GEO} material={SNAPJAW_MAT} />
                </group>
                <group ref={lower}>
                  <mesh geometry={SNAPJAW_LOWER_GEO} material={SNAPJAW_MAT} />
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </EnemyBase>
  )
}
