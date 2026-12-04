import { useCallback, useContext, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { useSlipAway } from './useSlipAway'
import { SNOW_SINK } from './slipAway.hot'
import { isDown } from './enemyDown'
import { leashedTurnRate, orbitStep } from './wanderLeash.hot'
import { useMarch } from './useMarch'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import {
  SNOWMAN_BODY_GEO, SNOWMAN_SCOUT_MAT,
  SNOWMAN_FACE_GEO, SNOWMAN_COAL_MAT,
  SNOWMAN_NOSE_GEO, SNOWMAN_NOSE_MAT,
  SNOWMAN_SCOUT_CROWN_GEO, SNOWMAN_SCOUT_SHARD_MAT,
} from './arcticEnemyAssets'

/** Per 60 fps frame: slow enough that a rank is still ahead when the rider reaches it. */
const MARCH_SPEED = 0.6

/** Smaller, faster scout snowman (0.9× the base model) with an icy tint and ice-shard crown. */
export default function SnowmanScout(props: EnemyProps) {
  const { theta, moveSpeed } = useEnemyRandom(props.id, (rng) => {
    const turn = 1 + rng() * 2
    const speed = 3 + rng() * 2
    return { theta: leashedTurnRate(speed, turn), moveSpeed: speed }
  })
  const modelRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)
  const heightFn = useContext(TerrainContext)
  const sink = useSlipAway(SNOW_SINK)

  const { heading, moving } = useMarch(props.motion)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, _spawnPos: THREE.Vector3, time: number, delta: number) => {
      const dt = delta * 60
      if (heading === undefined) {
        orbitStep(mesh.position, time, dt, moveSpeed, theta)
      } else if (moving()) {
        mesh.position.x += Math.cos(heading) * MARCH_SPEED * dt
        mesh.position.z += Math.sin(heading) * MARCH_SPEED * dt
      }
      const sunk = sink(mesh.position, time)
      if (sunk < 0) return 'escaped'
      mesh.position.y = heightFn(mesh.position.x, mesh.position.z) + 18 - sunk

      if (bodyRef.current) bodyRef.current.rotation.z = Math.sin(time * 3.5) * 0.06
    },
    [theta, moveSpeed, heightFn, sink, heading, moving],
  )

  useFrame(() => {
    const parent = modelRef.current?.parent
    // Shot down, it stays as it fell: a Flash Freeze statue doesn't swivel with the ride (#1381).
    if (!modelRef.current || !parent || isDown(parent)) return
    const dx = camera.position.x - parent.position.x
    const dz = camera.position.z - parent.position.z
    modelRef.current.rotation.y = Math.atan2(dx, dz)
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group ref={modelRef} scale={[0.9, 0.9, 0.9]}>
        <group ref={bodyRef}>
          <mesh geometry={SNOWMAN_BODY_GEO} material={SNOWMAN_SCOUT_MAT} />
          <mesh geometry={SNOWMAN_FACE_GEO} material={SNOWMAN_COAL_MAT} />
          <mesh geometry={SNOWMAN_NOSE_GEO} material={SNOWMAN_NOSE_MAT} />
          <mesh geometry={SNOWMAN_SCOUT_CROWN_GEO} material={SNOWMAN_SCOUT_SHARD_MAT} />
        </group>
      </group>
    </EnemyBase>
  )
}
