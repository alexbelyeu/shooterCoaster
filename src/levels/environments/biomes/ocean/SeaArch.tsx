import { useMemo } from 'react'
import * as THREE from 'three'
import { OCEAN_SEA_ARCH as spec } from './oceanLevel'
import { seaArchShape } from './seaArch'
import { createSeaArchGeometry } from './seaProps'
import { createCoralMaterial, createRockMaterial } from './seaMaterials'
import { createWreckGeometry, WRECK } from './wreck'
import { useDispose } from '../../shared/useDispose'

/** What level 3's ride threads (the `seaArch` mechanic), a static mesh each: the sea arch (#865) and the wreck on the first lift (#2413). */
export default function SeaArch() {
  const geometry = useMemo(() => createSeaArchGeometry(spec), [])
  const wreck = useMemo(() => createWreckGeometry(), [])
  const material = useMemo(() => createRockMaterial(), [])
  // Lit from ahead, so she glows a little in her own colours; her planks and sail are seen from both sides.
  const wreckMaterial = useMemo(() => Object.assign(createCoralMaterial(0.3), { side: THREE.DoubleSide }), [])
  useDispose(geometry, wreck, material, wreckMaterial)
  return (
    <>
      <mesh geometry={geometry} material={material} position={[spec.x, seaArchShape(spec).centreY, spec.z]} castShadow receiveShadow />
      <mesh geometry={wreck} material={wreckMaterial} position={WRECK.position} rotation={WRECK.rotation} castShadow receiveShadow />
    </>
  )
}
