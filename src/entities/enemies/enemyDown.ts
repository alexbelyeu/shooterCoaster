import type * as THREE from 'three'

/**
 * Enemies shot down and still mounted: in their kill pop, or standing as Flash Freeze ice (#1381). An enemy's own
 * per-frame pose (the snowmen turning to the camera) stops once its group is here; `EnemyBase` adds it at the kill.
 */
const down = new WeakSet<THREE.Object3D>()

export function markDown(group: THREE.Object3D): void {
  down.add(group)
}

export function isDown(group: THREE.Object3D): boolean {
  return down.has(group)
}
