import { useMemo } from 'react'
import * as THREE from 'three'
import { useDispose } from './useDispose'

/** What a sight (`NightSights`) and a champion's light (`Champion.glow`) are drawn with: their vertex colours, unlit. */
export function useUnlit(): THREE.Material {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), [])
  useDispose(material)
  return material
}
