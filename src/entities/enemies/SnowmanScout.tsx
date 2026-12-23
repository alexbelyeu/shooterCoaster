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
import { ENEMY_HIT_FLASH_MAT } from './SharedEnemyAssets'
import { FleetMesh } from './useFleetSeat'
import { SNOWMAN_LEFT_ARM_FLEET, SNOWMAN_RIGHT_ARM_FLEET, SNOWMAN_SCOUT_FLEET, SNOWMAN_SCOUT_SHOULDER } from './arcticEnemyAssets'
import { snowWobble } from './snowFamily'

/** Per 60 fps frame: slow enough that a rank is still ahead when the rider reaches it. */
const MARCH_SPEED = 0.6

/** The snow family's scout (#1343): smaller (0.9×), thinner and quicker, in a bobble beanie; it hops as it goes, arms out. */
export default function SnowmanScout(props: EnemyProps) {
  const { theta, moveSpeed } = useEnemyRandom(props.id, (rng) => {
    const turn = 1 + rng() * 2
    const speed = 3 + rng() * 2
    return { theta: leashedTurnRate(speed, turn), moveSpeed: speed }
  })
  const modelRef = useRef<THREE.Group>(null)
  const bodyRef = useRef<THREE.Group>(null)
  const leftArmRef = useRef<THREE.Mesh>(null)
  const rightArmRef = useRef<THREE.Mesh>(null)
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

      // A quick hop, its arms flapping with it.
      const hop = Math.abs(Math.sin(time * 6))
      if (bodyRef.current) {
        bodyRef.current.rotation.z = Math.sin(time * 3.5) * 0.06
        bodyRef.current.position.y = 4 * hop
      }
      if (leftArmRef.current) leftArmRef.current.rotation.z = -0.1 - 0.35 * hop
      if (rightArmRef.current) rightArmRef.current.rotation.z = 0.1 + 0.35 * hop
    },
    [theta, moveSpeed, heightFn, sink, heading, moving],
  )

  const onHit = useCallback(() => snowWobble(bodyRef.current, leftArmRef.current, rightArmRef.current), [])

  useFrame(() => {
    const parent = modelRef.current?.parent
    // Shot down, it stays as it fell: a Flash Freeze statue doesn't swivel with the ride (#1381).
    if (!modelRef.current || !parent || isDown(parent)) return
    const dx = camera.position.x - parent.position.x
    const dz = camera.position.z - parent.position.z
    modelRef.current.rotation.y = Math.atan2(dx, dz)
  })

  return (
    <EnemyBase {...props} updatePosition={updatePosition} onHit={onHit}>
      <group ref={modelRef} scale={[0.9, 0.9, 0.9]}>
        <group ref={bodyRef}>
          <FleetMesh fleet={SNOWMAN_SCOUT_FLEET} flash={ENEMY_HIT_FLASH_MAT} />
          <FleetMesh ref={leftArmRef} fleet={SNOWMAN_LEFT_ARM_FLEET} flash={ENEMY_HIT_FLASH_MAT} position={[-SNOWMAN_SCOUT_SHOULDER[0], SNOWMAN_SCOUT_SHOULDER[1], 0]} />
          <FleetMesh ref={rightArmRef} fleet={SNOWMAN_RIGHT_ARM_FLEET} flash={ENEMY_HIT_FLASH_MAT} position={SNOWMAN_SCOUT_SHOULDER} />
        </group>
      </group>
    </EnemyBase>
  )
}
