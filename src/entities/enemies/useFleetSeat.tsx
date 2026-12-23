import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import { useThree, type ThreeElements } from '@react-three/fiber'
import type * as THREE from 'three'
import type { EnemyFleet } from './enemyFleet'
import { setFlashMaterial } from './hitFlash'

/** Seats the enemy's mesh (the returned ref) in `fleet` while it is mounted (`enemyFleet.ts`); `null` seats it nowhere. */
export function useFleetSeat(fleet: EnemyFleet | null) {
  const meshRef = useRef<THREE.Mesh>(null)
  const scene = useThree((s) => s.scene)

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh || !fleet) return
    const seat = fleet.join(mesh, scene)
    return () => fleet.leave(seat)
  }, [fleet, scene])

  return meshRef
}

type FleetMeshProps = Omit<ThreeElements['mesh'], 'ref' | 'geometry'> & {
  fleet: EnemyFleet
  /** Its hit flash, in place of the shared white one; the fleet's own material when left out (a glow a flash would still). */
  flash?: THREE.Material
  ref?: Ref<THREE.Mesh>
}

/**
 * One moving part of an enemy, seated in `fleet`. The seat lives and dies with the mesh: a bare `useFleetSeat` in the
 * enemy would keep the old mesh's when its model mounts afresh (a fed golem's new size).
 */
export function FleetMesh({ fleet, flash = fleet.plain, ref, ...props }: FleetMeshProps) {
  const seat = useFleetSeat(fleet)
  useImperativeHandle(ref, () => seat.current!)
  useLayoutEffect(() => setFlashMaterial(seat.current!, flash), [seat, flash])
  return <mesh material={fleet.plain} {...props} ref={seat} geometry={fleet.geometry} />
}
