import * as THREE from 'three'
import { EnemyFleet } from '@/entities/enemies/enemyFleet'
import type { Warmable } from '@/entities/enemies/warmable'

/** A stand-in for every program `warmup` can draw (#1188): a box for each material, an instanced one for each fleet, a copy of each specimen. */
export function enemySpecimens(warmup: readonly Warmable[], box: THREE.BufferGeometry): THREE.Object3D[] {
  return warmup.flatMap((item): THREE.Object3D[] => {
    if (item instanceof EnemyFleet) return [new THREE.InstancedMesh(box, item.plain, 1)]
    if (item instanceof THREE.Mesh) return [item.clone()]
    return (Array.isArray(item) ? item : [item]).map((m) => new THREE.Mesh(box, m))
  })
}
