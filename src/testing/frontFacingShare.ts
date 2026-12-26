import * as THREE from 'three'

/** For tests: fraction of a non-indexed geometry's triangles whose winding (CCW = front) agrees with their vertex normals. */
export function frontFacingShare(g: THREE.BufferGeometry): number {
  const pos = g.attributes.position
  const nor = g.attributes.normal
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  let agree = 0
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i)
    b.fromBufferAttribute(pos, i + 1)
    c.fromBufferAttribute(pos, i + 2)
    const face = b.sub(a).cross(c.sub(a))
    n.fromBufferAttribute(nor, i)
    if (face.dot(n) > 0) agree++
  }
  return agree / (pos.count / 3)
}
