import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createRng } from '@/utils/rng'
import { pose } from './shared/paintedParts'
import StaticInstances from './shared/StaticInstances'
import { sceneSeconds } from '@/testing/e2eState'

interface SunkenCityProps {
  position: [number, number, number]
}

// Shared geometries — scaled up for visibility
const COLUMN_GEO = new THREE.CylinderGeometry(8, 10, 1, 6)
const DOME_GEO = new THREE.SphereGeometry(150, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2)
const ARCH_GEO = new THREE.TorusGeometry(50, 6, 6, 12, Math.PI)
const FLOOR_GEO = new THREE.BoxGeometry(250, 6, 160)
const RUNE_GEO = new THREE.BoxGeometry(8, 12, 1)
const CRYSTAL_GEO = new THREE.OctahedronGeometry(18, 0)
const PILLAR_CAP_GEO = new THREE.CylinderGeometry(12, 8, 8, 6)
const WALL_GEO = new THREE.BoxGeometry(80, 40, 6)

// Materials — brighter to be visible underwater
const stone = (color: string) => new THREE.MeshPhongMaterial({ color, flatShading: true })
const STONE_MAT = stone('#7a9a8a')
const COLUMN_MAT = stone('#8aaa9a')
const FLOOR_MAT = stone('#6a8a7a')
const DOME_MAT = new THREE.MeshPhongMaterial({
  color: '#6a9a8a',
  flatShading: true,
  transparent: true,
  opacity: 0.6,
  side: THREE.DoubleSide,
})
const RUNE_MAT = new THREE.MeshStandardMaterial({
  color: '#00ffaa',
  emissive: '#00ffaa',
  toneMapped: false,
})
const CRYSTAL_MAT = new THREE.MeshStandardMaterial({
  color: '#40e0d0',
  emissive: '#00ffcc',
  emissiveIntensity: 5,
  toneMapped: false,
  transparent: true,
  opacity: 0.9,
})
const WALL_MAT = stone('#5a7a6a')

/** The towers that break the surface: x, z, height over the city's floor and girth in columns. */
const TOWERS = [
  [70, 95, 250, 2.6],
  [60, -75, 190, 2.8],
  [-40, 175, 170, 2.4],
  [-60, -170, 230, 2.6],
  [-120, 40, 290, 3],
]

/** `count` places evenly round the city's middle, `radius` out: `place` poses one from its x, z and angle (in turns of a `count`th, from `first`). */
const round = (count: number, radius: number, place: (x: number, z: number, angle: number) => THREE.Matrix4, first = 0) =>
  Array.from({ length: count }, (_, i) => {
    const angle = ((i + first) / count) * Math.PI * 2
    return place(Math.cos(angle) * radius, Math.sin(angle) * radius, angle)
  })

/** One instanced draw call per repeated part. */
function layoutCity() {
  const rng = createRng(2120)
  const caps: THREE.Matrix4[] = []
  /** A column `height` tall, capped unless it is a broken one. */
  const column = (x: number, z: number, height: number, girth = 1) => {
    if (height > 60) caps.push(pose([x, height - 30, z], undefined, [girth, girth, girth]))
    return pose([x, height / 2 - 30, z], undefined, [girth, height, girth])
  }
  const rune = (low: number, rise: number) => (x: number, z: number, angle: number) => pose([x, low + rng() * rise, z], [0, angle, 0])
  // In this order: each draws from the one `rng`.
  const columns = [
    ...round(12, 130, (x, z) => column(x, z, rng() > 0.5 ? 30 + rng() * 40 : 90)),
    ...TOWERS.map(([x, z, height, girth]) => column(x, z, height, girth)),
  ]
  const walls = round(6, 160, (x, z, angle) => {
    const height = 20 + rng() * 30
    return pose([x, height / 2 - 25, z], [0, angle, rng() * 0.1], [1, height / 40, 1])
  }, 0.5)
  return [
    { geometry: FLOOR_GEO, material: FLOOR_MAT, matrices: [pose([40, -30, 30], [0.08, 0.2, 0.04]), pose([-50, -35, -20], [-0.05, -0.4, 0.03], [0.7, 1, 0.8])] },
    { geometry: COLUMN_GEO, material: COLUMN_MAT, matrices: columns },
    { geometry: PILLAR_CAP_GEO, material: STONE_MAT, matrices: caps },
    { geometry: ARCH_GEO, material: STONE_MAT, matrices: round(4, 130, (x, z, angle) => pose([x, 25, z], [0, angle + Math.PI / 2, 0])) },
    { geometry: WALL_GEO, material: WALL_MAT, matrices: walls },
    // Glowing runes on the dome's surface, then on the columns.
    { geometry: RUNE_GEO, material: RUNE_MAT, matrices: [...round(8, 145, rune(-10, 40)), ...round(6, 128, rune(10, 20))] },
  ]
}

/**
 * Massive partially-submerged Atlantis-style ruins.
 * Central dome, ring of columns (some broken), archways, walls, glowing runes, crystal.
 */
export default function SunkenCity({ position }: SunkenCityProps) {
  const crystalRef = useRef<THREE.Mesh>(null)
  const city = useMemo(() => layoutCity(), [])

  useFrame(({ clock }) => {
    const t = sceneSeconds(clock.elapsedTime)
    // Rotate floating crystal
    if (crystalRef.current) {
      crystalRef.current.rotation.y = t * 0.5
      crystalRef.current.position.y = 80 + Math.sin(t * 0.8) * 5
    }
    // Pulse rune glow (one material shared by every rune)
    RUNE_MAT.emissiveIntensity = 3 + Math.sin(t * 1.5) * 2.0
  })

  return (
    <group position={position}>
      {/* Central dome */}
      <mesh geometry={DOME_GEO} material={DOME_MAT} position={[0, -20, 0]} />

      {city.map((part, i) => <StaticInstances key={i} {...part} />)}

      {/* Floating crystal above dome — large, bright, visible above water */}
      <mesh ref={crystalRef} geometry={CRYSTAL_GEO} material={CRYSTAL_MAT} position={[0, 80, 0]} />
    </group>
  )
}
