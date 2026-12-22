import { useMemo } from 'react'
import * as THREE from 'three'
import { OCEAN_SEA_ARCH as spec } from './oceanLevel'
import { seaArchShape } from './seaArch'
import { createSeaArchGeometry } from './seaProps'
import { useDispose } from '../../shared/useDispose'

/** The sea arch level 3's ride threads (#865, the `seaArch` mechanic): one static mesh of stack rock across the rails. */
export default function SeaArch() {
  const geometry = useMemo(() => createSeaArchGeometry(spec), [])
  const material = useMemo(
    () => new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x333333, shininess: 18 }),
    [],
  )
  useDispose(geometry, material)
  return <mesh geometry={geometry} material={material} position={[spec.x, seaArchShape(spec).centreY, spec.z]} castShadow receiveShadow />
}
