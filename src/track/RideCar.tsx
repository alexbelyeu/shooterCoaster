import { useMemo, type Ref } from 'react'
import type * as THREE from 'three'
import { useDispose } from '@/levels/environments/shared/useDispose'
import { useWorld } from '@/levels/environments/worlds'
import { buildRideCar, createRideCarMaterial, type CarLivery } from './carLivery'

/** The front of the car you ride in (#2765), in its world's livery; `CoasterCamera` places it. A world without one shows none. */
export default function RideCar({ ref, scale }: { ref: Ref<THREE.Mesh>; scale: number }) {
  const { car } = useWorld()
  return car && <Car ref={ref} scale={scale} livery={car} />
}

function Car({ ref, scale, livery }: { ref: Ref<THREE.Mesh>; scale: number; livery: CarLivery }) {
  const geometry = useMemo(() => buildRideCar(livery), [livery])
  const material = useMemo(createRideCarMaterial, [])
  useDispose(geometry, material)
  return <mesh ref={ref} name="ride-car" geometry={geometry} material={material} scale={scale} visible={false} />
}
