import type { RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type * as THREE from 'three'

/**
 * Turns an enemy's model to the rider every frame, or to `facing` (radians) while that is set. `place` is where the enemy
 * stands when the model's own parent isn't (a scaled enemy's wrapper sits at the origin); while it is null the model isn't turned.
 */
export function useFaceRider(
  modelRef: RefObject<THREE.Object3D | null>,
  { facing, place }: { facing?: RefObject<number | null>; place?: RefObject<THREE.Object3D | null> } = {},
) {
  const camera = useThree((s) => s.camera)
  useFrame(() => {
    const model = modelRef.current
    const at = place ? place.current : model?.parent
    if (!model || !at) return
    model.rotation.y = facing?.current ?? Math.atan2(camera.position.x - at.position.x, camera.position.z - at.position.z)
  })
}
