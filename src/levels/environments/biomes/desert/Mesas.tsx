import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import StaticInstances from '../../shared/StaticInstances'
import type { Mesa } from './desertLayout'
import { buildMesaRock } from './mesaRock'

/** Stepped sandstone mesas: one merged geometry, one draw call. */
export default function Mesas({ mesas }: { mesas: readonly Mesa[] }) {
  const geometry = useMemo(() => buildMesaRock(), [])
  const material = useMemo(() => new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x2a1a10, shininess: 12 }), [])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  return <StaticInstances placements={mesas} geometry={geometry} material={material} />
}
