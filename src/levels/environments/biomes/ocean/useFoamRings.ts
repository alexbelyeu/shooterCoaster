import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { sceneSeconds } from '@/testing/e2eState'
import { useDispose } from '../../shared/useDispose'
import { createFoamMaterial, createFoamRingGeometry } from './seaMaterials'

/** The foam rings' geometry and material on the sea's clock, fading out from `near` to `far` off the camera. */
export function useFoamRings(near: number, far: number) {
  const foam = useMemo(() => ({ geometry: createFoamRingGeometry(), ...createFoamMaterial(near, far) }), [near, far])
  useDispose(foam)
  useFrame(({ clock }) => {
    foam.uTime.value = sceneSeconds(clock.elapsedTime)
  })
  return foam
}
