import { useMemo } from 'react'
import * as THREE from 'three'
import StaticInstances from '../../shared/StaticInstances'
import type { YawPlacement } from '../../shared/yawScaleMatrix'
import type { Mesa } from './desertLayout'
import { addLamps } from './chainLight'
import { buildMesaRock } from './mesaRock'
import { useDispose } from '../../shared/useDispose'

/** Forty doorways round a mesa's cliff. */
const MESA_DOORS = 'atan(vStone.z, vStone.x) * 101.86'

/** One banded sandstone geometry (the mesas', the arches'), instanced: one draw call. `lamps`: the lost city is cut into it (`chainLight.ts`). */
export function Sandstone({ build, placements, lamps }: { build: () => THREE.BufferGeometry; placements: readonly YawPlacement[]; lamps?: boolean }) {
  const geometry = useMemo(build, [build])
  const material = useMemo(() => {
    const stone = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: 0x2a1a10, shininess: 12 })
    return lamps ? addLamps(stone, 'mesa', MESA_DOORS) : stone
  }, [lamps])

  useDispose(geometry, material)

  return <StaticInstances placements={placements} geometry={geometry} material={material} />
}

/** Stepped sandstone mesas. */
export default function Mesas({ mesas }: { mesas: readonly Mesa[] }) {
  return <Sandstone build={buildMesaRock} placements={mesas} lamps />
}
