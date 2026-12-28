import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import type { ArcTable } from '@/track/arcLength'
import type { HeightFunction } from '@/utils/terrainNoise'
import { groundBurst } from '@/entities/bosses/groundBurst'
import { SAND_BURST_DEATH_STYLE } from '@/effects/worldDeathStyles/desert'
import { smoothstep } from '@/utils/ease'
import { levelTime } from '@/store/useGameStore'
import { useDispose } from '../../shared/useDispose'
import { chainLight } from './chainLight'
import { HOUSE, HOUSE_DOWN, layoutCity, layoutHouses, MINARET, PLOUGHING } from './city'
import { broughtDown, ploughedThrough } from './city.hot'
import { desertObstacles, type Mesa } from './desertLayout'
import { buildPyramidStone, createPyramidStoneMaterial, type StoneBlock } from './pyramidStone'

/** How deep a fallen building goes, and how long it takes; it leans one in one as it sinks. */
const DOWN = 700
const FALL_S = 1

const _matrix = new THREE.Matrix4()

/** One kind of building where `matrices` stand; the Giant Scorpion brings them down as it ploughs through. `buried`: they lie that deep until a long chain raises them, a quarter with each milestone. */
function Buildings({ name, blocks, matrices, material, buried = 0 }: { name: string; blocks: readonly StoneBlock[]; matrices: readonly THREE.Matrix4[]; material: THREE.Material; buried?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const { buildings, geometry } = useMemo(
    () => ({
      // The level second each gave way: a new run starts before it, with the city standing.
      buildings: matrices.map((matrix) => ({ matrix, x: matrix.elements[12], z: matrix.elements[14], fellAt: Infinity })),
      geometry: buildPyramidStone(blocks, 48),
    }),
    [blocks, matrices],
  )
  useDispose(geometry)

  useFrame(({ camera }) => {
    const mesh = meshRef.current!
    const now = levelTime()
    const lit = chainLight.lit.value
    mesh.visible = !buried || lit > 0
    for (let i = 0; i < buildings.length; i++) {
      const building = buildings[i]
      if (now < building.fellAt) {
        const falls = buried ? ploughedThrough(building, PLOUGHING) : broughtDown(building, camera.position, PLOUGHING)
        building.fellAt = falls ? now : Infinity
        if (falls && !buried) groundBurst(SAND_BURST_DEATH_STYLE, building.x, building.matrix.elements[13], building.z)
      }
      const down = smoothstep((now - building.fellAt) / FALL_S)
      _matrix.copy(building.matrix)
      _matrix.elements[4] += down
      _matrix.elements[13] -= down * DOWN + buried * (1 - smoothstep(lit - (i % 4)))
      mesh.setMatrixAt(i, _matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  // Its bounds would be the buried houses': never culled, and not drawn without a chain.
  return <instancedMesh name={name} ref={meshRef} args={[geometry, material, buildings.length]} frustumCulled={!buried} />
}

/** The buried city beside the flats' slalom and the final lift: its towers, and by a long chain its houses, up out of the sand (#2902). No torch burns in it, day or night, until that chain lights its lamps (`chainLight.ts`). */
export default function BuriedCity({ groundFn, track, mesas }: { groundFn: HeightFunction; track: ArcTable; mesas: readonly Mesa[] }) {
  const { material, towers, houses } = useMemo(
    () => ({
      material: createPyramidStoneMaterial(0),
      towers: layoutCity(groundFn, track),
      houses: layoutHouses(groundFn, track, desertObstacles(mesas)),
    }),
    [groundFn, track, mesas],
  )
  useDispose(material)

  return (
    <>
      <Buildings name="minarets" blocks={MINARET} matrices={towers} material={material} />
      <Buildings name="houses" blocks={HOUSE} matrices={houses} material={material} buried={HOUSE_DOWN} />
    </>
  )
}
