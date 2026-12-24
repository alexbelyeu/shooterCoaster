import type { RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'
import { isDown } from './enemyDown'

/** Turns a snowman's model to the rider every frame; shot down it stays as it fell, or a Flash Freeze statue would swivel with the ride (#1381). */
export function useSnowFacing(model: RefObject<THREE.Object3D | null>): void {
  const camera = useThree((s) => s.camera)
  useFrame(() => {
    const parent = model.current?.parent
    if (!model.current || !parent || isDown(parent)) return
    model.current.rotation.y = Math.atan2(camera.position.x - parent.position.x, camera.position.z - parent.position.z)
  })
}

/** The snow family's hit reaction (#1343): knocked askew with its arms flung up, held through the kill pop's flash. */
export function snowWobble(body: THREE.Object3D | null, left: THREE.Object3D | null, right: THREE.Object3D | null): void {
  if (body) body.rotation.set(-0.12, body.rotation.y, 0.24)
  if (left) left.rotation.z = -1
  if (right) right.rotation.z = 1
}
