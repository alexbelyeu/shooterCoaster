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
import { HOUSE, HOUSE_DOWN, JETTY, jettyObstacles, layoutCity, layoutHouses, layoutJetties, layoutRoofs, MINARET, PLOUGHING, ROOF } from './city'
import { broughtDown, ploughedThrough } from './city.hot'
import { desertObstacles, type Mesa } from './desertLayout'
import { buildPyramidStone, createPyramidStoneMaterial, type StoneBlock } from './pyramidStone'

/** How deep a fallen building goes, and how long it takes; it leans one in one as it sinks. */
const DOWN = 700
const FALL_S = 1

const _matrix = new THREE.Matrix4()

type XZ = { x: number; z: number }

const stands = () => false
const minaretFalls = (tower: XZ, eye: XZ) => broughtDown(tower, eye, PLOUGHING)
const houseFalls = (house: XZ) => ploughedThrough(house, PLOUGHING)

/** One kind of building where `matrices` stand; the Giant Scorpion brings down those that give way to it (`falls`) as it ploughs through. `buried`: they lie that deep until a long chain raises them, a quarter with each milestone. */
function Buildings({ name, blocks, matrices, material, falls, buried = 0 }: { name: string; blocks: readonly StoneBlock[]; matrices: readonly THREE.Matrix4[]; material: THREE.Material; falls: (building: XZ, eye: XZ) => boolean; buried?: number }) {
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
        const givesWay = falls(building, camera.position)
        building.fellAt = givesWay ? now : Infinity
        if (givesWay && !buried) groundBurst(SAND_BURST_DEATH_STYLE, building.x, building.matrix.elements[13], building.z)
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

/** The buried city beside the flats' slalom and the final lift: its towers, the ones that lean out over the lift (#2946), and by a long chain its houses, up out of the sand (#2902). No torch burns in it, day or night, until that chain lights its lamps (`chainLight.ts`). */
export default function BuriedCity({ groundFn, track, mesas }: { groundFn: HeightFunction; track: ArcTable; mesas: readonly Mesa[] }) {
  const { material, towers, jetties, roofs, houses } = useMemo(
    () => {
      const jetties = layoutJetties(track)
      return {
        material: createPyramidStoneMaterial(0),
        towers: layoutCity(groundFn, track),
        jetties,
        roofs: layoutRoofs(track),
        houses: layoutHouses(groundFn, track, [...desertObstacles(mesas), ...jettyObstacles(jetties)]),
      }
    },
    [groundFn, track, mesas],
  )
  useDispose(material)

  return (
    <>
      <Buildings name="minarets" blocks={MINARET} matrices={towers} material={material} falls={minaretFalls} />
      <Buildings name="jetties" blocks={JETTY} matrices={jetties} material={material} falls={stands} />
      <Buildings name="roofs" blocks={ROOF} matrices={roofs} material={material} falls={stands} />
      <Buildings name="houses" blocks={HOUSE} matrices={houses} material={material} falls={houseFalls} buried={HOUSE_DOWN} />
    </>
  )
}
