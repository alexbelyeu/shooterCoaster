import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { GullOrbit } from './seaPlacement'
import { createGullGeometry } from './seaProps'
import { createGullMaterial } from './seaMaterials'
import { useDispose } from '../../shared/useDispose'
import { sceneSeconds } from '@/testing/e2eState'

const BANK = 0.35
// Big enough to read as birds (not specks) above stacks 1300+ units away.
const GULL_SCALE = 1.6

export default function Seabirds({ orbits }: { orbits: readonly GullOrbit[] }) {
  const geometry = useMemo(() => createGullGeometry(), [])
  const gull = useMemo(() => createGullMaterial(), [])
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const bird = useMemo(() => {
    const o = new THREE.Object3D()
    o.scale.setScalar(GULL_SCALE)
    return o
  }, [])

  useDispose(geometry, gull.material)

  useFrame(({ clock }) => {
    const mesh = meshRef.current
    if (!mesh) return
    const t = sceneSeconds(clock.elapsedTime)
    gull.uTime.value = t
    for (let i = 0; i < orbits.length; i++) {
      const o = orbits[i]
      const a = o.phase + o.speed * t
      const dir = Math.sign(o.speed)
      bird.position.set(o.cx + Math.cos(a) * o.radius, o.y + Math.sin(t * 0.4 + o.phase) * 6, o.cz + Math.sin(a) * o.radius)
      // Nose (+z) along the direction of travel, banked into the turn.
      bird.rotation.set(0, Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir), BANK * dir, 'YXZ')
      bird.updateMatrix()
      mesh.setMatrixAt(i, bird.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  if (orbits.length === 0) return null
  return <instancedMesh ref={meshRef} args={[geometry, gull.material, orbits.length]} frustumCulled={false} />
}
