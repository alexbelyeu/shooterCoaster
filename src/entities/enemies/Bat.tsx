import { useCallback, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import EnemyBase, { type EnemyProps } from './EnemyBase'
import { useEnemyRandom } from './enemyRandom'
import { BAT_FLEET, BAT_GEO, BAT_MAT, BAT_TIME } from './mineEnemyAssets'
import { useFleetSeat } from './useFleetSeat'

/** The bat's flutter round its spot: a loose loop with a jinking bob, in world units. */
const FLUTTER = { x: 34, y: 14, z: 22, jink: 6 } as const
/** Radians of loop per game second. */
const FLUTTER_RATE = 1.3

/**
 * A bat (brief: docs/art/ENEMIES.md, #1184): a plum cave bat with glowing red eyes and wing bones, fluttering a loose,
 * jinking loop round where it was placed, its face to the rider, its wings beating on the game clock (`BAT_TIME`).
 */
export default function Bat(props: EnemyProps) {
  const { phase, hand } = useEnemyRandom(props.id, (rng) => ({
    phase: rng() * Math.PI * 2,
    hand: rng() < 0.5 ? -1 : 1,
  }))
  const modelRef = useRef<THREE.Group>(null)
  const camera = useThree((s) => s.camera)

  const updatePosition = useCallback(
    (mesh: THREE.Object3D, spawnPos: THREE.Vector3, time: number) => {
      BAT_TIME.value = time
      const f = time * FLUTTER_RATE + phase
      mesh.position.x = spawnPos.x + Math.sin(f) * FLUTTER.x * hand
      mesh.position.z = spawnPos.z + Math.cos(f) * FLUTTER.z
      mesh.position.y = spawnPos.y + Math.sin(2 * f) * FLUTTER.y + Math.sin(7.3 * f) * FLUTTER.jink
      const model = modelRef.current
      if (model) model.rotation.z = -Math.cos(f) * 0.4 * hand
    },
    [phase, hand],
  )

  useFrame(() => {
    const model = modelRef.current
    if (!model?.parent) return
    model.rotation.y = Math.atan2(camera.position.x - model.parent.position.x, camera.position.z - model.parent.position.z)
  })
  const meshRef = useFleetSeat(BAT_FLEET)

  return (
    <EnemyBase {...props} updatePosition={updatePosition}>
      <group ref={modelRef} scale={[8, 8, 8]}>
        <mesh ref={meshRef} geometry={BAT_GEO} material={BAT_MAT} />
      </group>
    </EnemyBase>
  )
}
