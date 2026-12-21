import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import StaticInstances from '../../shared/StaticInstances'
import type { YawPlacement } from '../../shared/yawScaleMatrix'
import type { Mesa } from './desertLayout'
import { buildMesaRock } from './mesaRock'

/** One banded sandstone geometry (the mesas', the arches'), instanced: one draw call. */
export function Sandstone({ build, placements }: { build: () => THREE.BufferGeometry; placements: readonly YawPlacement[] }) {
  const geometry = useMemo(build, [build])
  const material = useMemo(() => new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x2a1a10, shininess: 12 }), [])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  return <StaticInstances placements={placements} geometry={geometry} material={material} />
}

/** Stepped sandstone mesas. */
export default function Mesas({ mesas }: { mesas: readonly Mesa[] }) {
  return <Sandstone build={buildMesaRock} placements={mesas} />
}
