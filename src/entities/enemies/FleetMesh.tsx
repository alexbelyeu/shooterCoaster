import { useImperativeHandle, type Ref } from 'react'
import type { ThreeElements } from '@react-three/fiber'
import type * as THREE from 'three'
import type { EnemyFleet } from './enemyFleet'
import { useFleetSeat } from './useFleetSeat'

type FleetMeshProps = Omit<ThreeElements['mesh'], 'ref' | 'geometry'> & { fleet: EnemyFleet; ref?: Ref<THREE.Mesh> }

/**
 * One moving part of an enemy, seated in `fleet`. The seat lives and dies with the mesh: a bare `useFleetSeat` in the
 * enemy would keep the old mesh's when its model mounts afresh (a fed golem's new size).
 */
export default function FleetMesh({ fleet, ref, ...props }: FleetMeshProps) {
  const seat = useFleetSeat(fleet)
  useImperativeHandle(ref, () => seat.current as THREE.Mesh, [seat])
  return <mesh material={fleet.plain} {...props} ref={seat} geometry={fleet.geometry} />
}
