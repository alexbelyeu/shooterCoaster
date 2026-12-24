import type * as THREE from 'three'

/** The snow family's hit reaction (#1343): knocked askew with its arms flung up, held through the kill pop's flash. */
export function snowWobble(body: THREE.Object3D | null, left: THREE.Object3D | null, right: THREE.Object3D | null): void {
  if (body) body.rotation.set(-0.12, body.rotation.y, 0.24)
  if (left) left.rotation.z = -1
  if (right) right.rotation.z = 1
}
