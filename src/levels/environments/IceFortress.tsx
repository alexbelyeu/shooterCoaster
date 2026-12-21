import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { sceneSeconds } from '@/testing/e2eState'

// Shared geometries
const TOWER_GEO = new THREE.CylinderGeometry(15, 18, 120, 8)
const SIDE_TOWER_GEO = new THREE.CylinderGeometry(8, 10, 80, 8)
const WALL_GEO = new THREE.BoxGeometry(1, 40, 4)
const BATTLEMENT_GEO = new THREE.BoxGeometry(5, 8, 5)
const GATE_GEO = new THREE.TorusGeometry(20, 4, 6, 12, Math.PI)
const SPIKE_GEO = new THREE.ConeGeometry(3, 18, 4)
const CRYSTAL_GEO = new THREE.OctahedronGeometry(10, 0)
const CONE_CAP_GEO = new THREE.ConeGeometry(18, 30, 6)
const SIDE_CONE_CAP_GEO = new THREE.ConeGeometry(12, 20, 6)

// Materials — translucent icy look
const ice = (color: string, opacity: number, side: THREE.Side = THREE.FrontSide) =>
  new THREE.MeshPhongMaterial({ color, flatShading: true, transparent: true, opacity, side })
const ICE_MAT = ice('#a0d0f0', 0.7, THREE.DoubleSide)
const ICE_WALL_MAT = ice('#c0e8ff', 0.6, THREE.DoubleSide)
const BATTLEMENT_MAT = ice('#b0d8f0', 0.75)
const GATE_MAT = ice('#80c0e0', 0.65)
const SPIKE_MAT = ice('#d0f0ff', 0.8)
const CAP_MAT = ice('#90c8e8', 0.75)
const CRYSTAL_MAT = new THREE.MeshStandardMaterial({
  color: '#80d0ff',
  emissive: '#40a0dd',
  emissiveIntensity: 3,
  toneMapped: false,
  transparent: true,
  opacity: 0.9,
})

type Vec3 = [number, number, number]

/** The fortress's still pieces, in the order their meshes mount: geometry, material, position, rotation, scale. */
function fortressPieces() {
  const pieces: [THREE.BufferGeometry, THREE.Material, Vec3, Vec3?, Vec3?][] = [
    [TOWER_GEO, ICE_MAT, [0, 60, 0]],
    [CONE_CAP_GEO, CAP_MAT, [0, 125, 0]],
  ]
  const sideTowers = Array.from({ length: 4 }, (_, i) => {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4
    return { x: Math.cos(angle) * 55, z: Math.sin(angle) * 55 }
  })
  for (const { x, z } of sideTowers) pieces.push([SIDE_TOWER_GEO, ICE_MAT, [x, 40, z]], [SIDE_CONE_CAP_GEO, CAP_MAT, [x, 85, z]])
  // Each wall runs to the next tower, five battlements along its top
  const battlements: typeof pieces = []
  sideTowers.forEach(({ x, z }, i) => {
    const next = sideTowers[(i + 1) % 4]
    const dx = next.x - x
    const dz = next.z - z
    pieces.push([WALL_GEO, ICE_WALL_MAT, [x + dx / 2, 20, z + dz / 2], [0, Math.atan2(dx, dz), 0], [Math.hypot(dx, dz), 1, 1]])
    for (let j = 1; j < 6; j++) battlements.push([BATTLEMENT_GEO, BATTLEMENT_MAT, [x + (dx * j) / 6, 44, z + (dz * j) / 6]])
  })
  pieces.push(...battlements, [GATE_GEO, GATE_MAT, [0, 15, 55]])
  const rng = createRng(2420)
  /** An ice spike `r` out from (x, z) at `angle`, leaning `lean` outward. */
  const spike = (x: number, z: number, angle: number, r: number, y: number, lean: number) =>
    pieces.push([SPIKE_GEO, SPIKE_MAT, [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r], [Math.cos(angle) * lean, 0, Math.sin(angle) * lean]])
  for (let i = 0; i < 5; i++) spike(0, 0, (i / 5) * Math.PI * 2, 14, 110 + rng() * 15, 0.3)
  for (const { x, z } of sideTowers) for (let i = 0; i < 3; i++) spike(x, z, rng() * Math.PI * 2, 8, 75 + rng() * 10, 0.25)
  return pieces
}

/**
 * Towering crystalline ice fortress — hexagonal central tower,
 * 4 side towers, connecting walls, battlements, gate arch, ice spikes,
 * and a floating crystal above the central tower.
 */
export default function IceFortress({ position }: { position: Vec3 }) {
  const crystalRef = useRef<THREE.Mesh>(null)
  const pieces = useMemo(fortressPieces, [])

  useFrame(({ clock }) => {
    const t = sceneSeconds(clock.elapsedTime)
    if (crystalRef.current) {
      crystalRef.current.rotation.y = t * 0.6
      crystalRef.current.position.y = 140 + Math.sin(t * 0.7) * 5
    }
  })

  return (
    <group position={position}>
      {pieces.map(([geometry, material, at, rotation, scale], i) => (
        <mesh key={i} geometry={geometry} material={material} position={at} rotation={rotation} scale={scale} />
      ))}
      <mesh ref={crystalRef} geometry={CRYSTAL_GEO} material={CRYSTAL_MAT} position={[0, 140, 0]} />
    </group>
  )
}
