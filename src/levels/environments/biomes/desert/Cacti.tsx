import { useMemo } from 'react'
import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { scatterPositions } from '../../shared/scatter'
import { offSinkhole } from '@/entities/bosses/scorpionSinkhole'
import { roundCaster, type ShadowCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { pose } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'

/** The columnar cactus trunk's base radius (scale 1), which its contact shadow reads too. */
const COLUMNAR_BASE_RADIUS = 4

/** The cacti's rounded top of radius `r`, down to `theta` from its pole. */
const dome = (r: number, theta: number, around = 8, down = 6) => new THREE.SphereGeometry(r, around, down, 0, Math.PI * 2, 0, theta)

/** Saguaro, barrel and columnar cacti (rendered first by DesertDecorations). */
export default function Cacti({ heightFn }: { heightFn: HeightFunction }) {
  const { props, casters } = useMemo(() => {
    const [saguaros, barrels, columnars] = [40, 50, 60].map((count, i) => scatterPositions(createRng(2310 + i), count, i === 1 ? 300 : 400, 2800, heightFn).filter(offSinkhole))
    const casters: ShadowCaster[] = []
    const [green, barrelGreen] = ['#2a7d3a', '#3a8a3a'].map((color) => new THREE.MeshPhongMaterial({ color, specular: '#558844', shininess: 20, flatShading: true }))
    const prop = (geometry: THREE.BufferGeometry, material: THREE.Material) => ({ geometry, material, matrices: [] as THREE.Matrix4[] })

    const ribs = 8
    const profile = Array.from({ length: 21 }, (_, i) => {
      const t = i / 20
      return new THREE.Vector2(3 * (1 - 0.3 * Math.pow(t - 0.5, 2)) + 0.3 * Math.sin(t * ribs * Math.PI), t * 40)
    })
    const trunk = prop(new THREE.LatheGeometry(profile, 12), green)
    const cap = prop(dome(3, Math.PI / 2), green)
    const arm = prop(new THREE.CylinderGeometry(1.8, 2, 1, 8), green)
    const saguaroRng = createRng(2313)
    for (const { x, y, z } of saguaros) {
      const r = saguaroRng()
      const trunkH = 50 + saguaroRng() * 40
      const heights = [15 + saguaroRng() * 20, 15 + saguaroRng() * 20]
      const rises = heights.map(() => trunkH * (0.3 + saguaroRng() * 0.3))
      casters.push(roundCaster(x, z, 4, 0.5, 1.5))
      // The trunk's geometry is 40 units tall
      trunk.matrices.push(pose([x, y, z], [0, saguaroRng() * Math.PI * 2, 0], [1, trunkH / 40, 1]))
      cap.matrices.push(pose([x, y + trunkH, z]))
      // The arms, 0, 1 (the right) or 2 a cactus: a level piece out from the trunk, an upright one at its end.
      for (const [i, side] of [-1, 1].entries()) {
        if (r < (i ? 0.2 : 0.6)) continue
        arm.matrices.push(
          pose([x + side * 7, y + rises[i], z], [0, 0, (-side * Math.PI) / 2], [1, 10, 1]),
          pose([x + side * 12, y + rises[i] + heights[i] / 2, z], undefined, [1, heights[i], 1]),
        )
      }
    }

    const barrel = prop(dome(1, Math.PI * 0.6, 10, 8), barrelGreen)
    const flower = prop(new THREE.ConeGeometry(0.4, 1, 5), new THREE.MeshPhongMaterial({ color: '#ff4466', flatShading: true }))
    const barrelRng = createRng(2314)
    for (const { x, y, z } of barrels) {
      const radius = 4 + barrelRng() * 5
      const height = radius * (1.2 + barrelRng() * 0.6)
      casters.push(roundCaster(x, z, radius, 0.5, 0.8))
      barrel.matrices.push(pose([x, y, z], [0, barrelRng() * Math.PI * 2, 0], [radius, height, radius]))
      if (barrelRng() < 0.6) flower.matrices.push(pose([x, y + height * 0.9, z], undefined, [3, 3, 3]))
    }

    const column = prop(new THREE.CylinderGeometry(3.5, COLUMNAR_BASE_RADIUS, 30, 10), green)
    const columnCap = prop(dome(3.5, Math.PI / 2), green)
    const columnRng = createRng(2315)
    for (const { x, y, z } of columnars) {
      const s = 0.8 + columnRng() * 1.2
      casters.push(roundCaster(x, z, COLUMNAR_BASE_RADIUS * s, 0.5, 1.2))
      column.matrices.push(pose([x, y + 15 * s, z], undefined, [s, s, s]))
      columnCap.matrices.push(pose([x, y + 30 * s, z], undefined, [s, 1, s]))
    }
    return { casters, props: [trunk, cap, arm, barrel, flower, column, columnCap] }
  }, [heightFn])
  useContactShadows(casters)
  useDispose(props)

  return props.map((p, i) => <StaticInstances key={i} {...p} />)
}
