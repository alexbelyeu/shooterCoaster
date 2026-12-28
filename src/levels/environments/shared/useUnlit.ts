import { useMemo } from 'react'
import * as THREE from 'three'
import { SOLID_FROM } from './lightDisc'
import { useDispose } from './useDispose'

/**
 * What a sight (`NightSights`) and a champion's light (`Champion.glow`) are drawn with: their vertex colours, unlit.
 * `soft` fades by the colours' alpha too (`lightDisc`), in one pass: three draws a see-through two-sided mesh twice otherwise.
 */
export function useUnlit(soft = false): THREE.Material {
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide, transparent: soft, depthWrite: !soft, forceSinglePass: true, userData: soft ? { solidFrom: SOLID_FROM } : {} }),
    [soft],
  )
  useDispose(material)
  return material
}
