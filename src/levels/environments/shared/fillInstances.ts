import type * as THREE from 'three'

/** Sets an InstancedMesh's matrices (and optional colours) once, and its bounds from them. */
export function fillInstances(mesh: THREE.InstancedMesh, matrices: readonly THREE.Matrix4[], colors?: readonly THREE.Color[]): void {
  matrices.forEach((m, i) => {
    mesh.setMatrixAt(i, m)
    if (colors) mesh.setColorAt(i, colors[i])
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.computeBoundingSphere()
}
