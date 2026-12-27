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
import { layoutCity, MINARET, PLOUGHING } from './city'
import { broughtDown } from './city.hot'
import { buildPyramidStone, createPyramidStoneMaterial } from './pyramidStone'

/** How deep a fallen tower goes, and how long it takes; it leans one in one as it sinks. */
const DOWN = 700
const FALL_S = 1

const _matrix = new THREE.Matrix4()

/** The buried city beside the flats' slalom and the final lift; the Giant Scorpion brings its towers down as it ploughs through. No torch burns in it, day or night, until a long chain lights its lamps (`chainLight.ts`). */
export default function BuriedCity({ groundFn, track }: { groundFn: HeightFunction; track: ArcTable }) {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const { towers, ...built } = useMemo(
    () => ({
      // The level second each gave way: a new run starts before it, with the city standing.
      towers: layoutCity(groundFn, track).map((matrix) => ({ matrix, x: matrix.elements[12], z: matrix.elements[14], fellAt: Infinity })),
      geometry: buildPyramidStone(MINARET, 48),
      material: createPyramidStoneMaterial(0),
    }),
    [groundFn, track],
  )
  useDispose(built)

  useFrame(({ camera }) => {
    const mesh = meshRef.current!
    const now = levelTime()
    for (let i = 0; i < towers.length; i++) {
      const tower = towers[i]
      if (now < tower.fellAt) {
        tower.fellAt = broughtDown(tower, camera.position, PLOUGHING) ? now : Infinity
        if (tower.fellAt === now) groundBurst(SAND_BURST_DEATH_STYLE, tower.x, tower.matrix.elements[13], tower.z)
      }
      const down = smoothstep((now - tower.fellAt) / FALL_S)
      _matrix.copy(tower.matrix)
      _matrix.elements[4] += down
      _matrix.elements[13] -= down * DOWN
      mesh.setMatrixAt(i, _matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh name="minarets" ref={meshRef} args={[built.geometry, built.material, towers.length]} />
}
