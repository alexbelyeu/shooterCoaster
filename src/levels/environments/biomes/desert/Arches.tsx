import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { ArchConfig } from '../../landmarkDimensions'
import StaticInstances from '../../shared/StaticInstances'
import { buildArchRock } from './archRock'

/** Sandstone arches, banded like the mesas: one merged geometry, one draw call. */
export default function Arches({ arches }: { arches: readonly ArchConfig[] }) {
  const geometry = useMemo(() => buildArchRock(), [])
  const material = useMemo(() => new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x2a1a10, shininess: 12 }), [])
  const placements = useMemo(() => arches.map((a) => ({ x: a.pos[0], y: a.pos[1], z: a.pos[2], yaw: a.rotY, scale: a.scale })), [arches])

  useEffect(() => {
    return () => {
      geometry.dispose()
      material.dispose()
    }
  }, [geometry, material])

  return <StaticInstances placements={placements} geometry={geometry} material={material} />
}
