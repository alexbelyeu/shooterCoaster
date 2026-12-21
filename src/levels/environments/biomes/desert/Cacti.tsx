import { useMemo, useEffect } from 'react'
import * as THREE from 'three'
import type { HeightFunction } from '@/utils/terrainNoise'
import { createRng } from '@/utils/rng'
import { scatterPositions } from '../../shared/scatter'
import { offSinkhole } from '@/entities/bosses/scorpionSinkhole'
import { roundCaster, type ShadowCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { pose } from '../../shared/paintedParts'

/** The columnar cactus trunk's base radius (scale 1), which its contact shadow reads too. */
const COLUMNAR_BASE_RADIUS = 4

/** Saguaro, barrel and columnar cacti (rendered first by DesertDecorations). */
export default function Cacti({ heightFn }: { heightFn: HeightFunction }) {
  const [saguaroPositions, barrelPositions, columnarPositions] = useMemo(
    () => [40, 50, 60].map((count, i) => scatterPositions(createRng(2310 + i), count, i === 1 ? 300 : 400, 2800, heightFn).filter(offSinkhole)),
    [heightFn],
  )
  useContactShadows(useMemo(() => saguaroPositions.map((p) => roundCaster(p.x, p.z, 4, 0.5, 1.5)), [saguaroPositions]))

  const [cactusMat, barrelMat, flowerMat2] = useMemo(
    () => [
      ...['#2a7d3a', '#3a8a3a'].map((color) => new THREE.MeshPhongMaterial({ color, specular: '#558844', shininess: 20, flatShading: true })),
      new THREE.MeshPhongMaterial({ color: '#ff4466', flatShading: true }),
    ],
    [],
  )

  const saguaroTrunkGeo = useMemo(() => {
    const pts: THREE.Vector2[] = []
    const ribs = 8
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const baseRadius = 3 * (1 - 0.3 * Math.pow(t - 0.5, 2))
      const ribBump = 0.3 * Math.sin(t * ribs * Math.PI)
      pts.push(new THREE.Vector2(baseRadius + ribBump, t * 40))
    }
    return new THREE.LatheGeometry(pts, 12)
  }, [])

  const saguaroCapGeo = useMemo(() => new THREE.SphereGeometry(3, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), [])
  const saguaroArmGeo = useMemo(() => new THREE.CylinderGeometry(1.8, 2, 1, 8), [])

  /** Trunks, their caps, and the arms (a level piece out from the trunk, an upright one at its end): 0, 1 (the right) or 2 a cactus. */
  const saguaros = useMemo(() => {
    const rng = createRng(2313)
    const trunks: THREE.Matrix4[] = []
    const caps: THREE.Matrix4[] = []
    const arms: THREE.Matrix4[] = []
    for (const { x, y, z } of saguaroPositions) {
      const r = rng()
      const trunkH = 50 + rng() * 40
      const heights = [15 + rng() * 20, 15 + rng() * 20]
      const rises = heights.map(() => trunkH * (0.3 + rng() * 0.3))
      // The trunk's geometry is 40 units tall
      trunks.push(pose([x, y, z], [0, rng() * Math.PI * 2, 0], [1, trunkH / 40, 1]))
      caps.push(pose([x, y + trunkH, z]))
      for (const [i, side] of [-1, 1].entries()) {
        if (r < (i ? 0.2 : 0.6)) continue
        arms.push(
          pose([x + side * 7, y + rises[i], z], [0, 0, (-side * Math.PI) / 2], [1, 10, 1]),
          pose([x + side * 12, y + rises[i] + heights[i] / 2, z], undefined, [1, heights[i], 1]),
        )
      }
    }
    return { trunks, caps, arms }
  }, [saguaroPositions])

  const barrelGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), [])
  const barrelFlowerGeo = useMemo(() => new THREE.ConeGeometry(0.4, 1, 5), [])

  const barrels = useMemo(() => {
    const rng = createRng(2314)
    const casters: ShadowCaster[] = []
    const bodies: THREE.Matrix4[] = []
    const flowers: THREE.Matrix4[] = []
    for (const { x, y, z } of barrelPositions) {
      const radius = 4 + rng() * 5
      const height = radius * (1.2 + rng() * 0.6)
      casters.push(roundCaster(x, z, radius, 0.5, 0.8))
      bodies.push(pose([x, y, z], [0, rng() * Math.PI * 2, 0], [radius, height, radius]))
      if (rng() < 0.6) flowers.push(pose([x, y + height * 0.9, z], undefined, [3, 3, 3]))
    }
    return { casters, bodies, flowers }
  }, [barrelPositions])
  useContactShadows(barrels.casters)

  const columnarGeo = useMemo(() => new THREE.CylinderGeometry(3.5, COLUMNAR_BASE_RADIUS, 30, 10), [])
  const columnarCapGeo = useMemo(() => new THREE.SphereGeometry(3.5, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), [])

  const columnars = useMemo(() => {
    const rng = createRng(2315)
    const casters: ShadowCaster[] = []
    const trunks: THREE.Matrix4[] = []
    const caps: THREE.Matrix4[] = []
    for (const { x, y, z } of columnarPositions) {
      const s = 0.8 + rng() * 1.2
      casters.push(roundCaster(x, z, COLUMNAR_BASE_RADIUS * s, 0.5, 1.2))
      trunks.push(pose([x, y + 15 * s, z], undefined, [s, s, s]))
      caps.push(pose([x, y + 30 * s, z], undefined, [s, 1, s]))
    }
    return { casters, trunks, caps }
  }, [columnarPositions])
  useContactShadows(columnars.casters)

  useEffect(() => {
    return () => {
      for (const o of [saguaroTrunkGeo, saguaroCapGeo, saguaroArmGeo, barrelGeo, barrelFlowerGeo, columnarGeo, columnarCapGeo, cactusMat, barrelMat, flowerMat2]) o.dispose()
    }
  }, [saguaroTrunkGeo, saguaroCapGeo, saguaroArmGeo, barrelGeo, barrelFlowerGeo, columnarGeo, columnarCapGeo, cactusMat, barrelMat, flowerMat2])

  return (
    <>
      <StaticInstances geometry={saguaroTrunkGeo} material={cactusMat} matrices={saguaros.trunks} />
      <StaticInstances geometry={saguaroCapGeo} material={cactusMat} matrices={saguaros.caps} />
      <StaticInstances geometry={saguaroArmGeo} material={cactusMat} matrices={saguaros.arms} />
      <StaticInstances geometry={barrelGeo} material={barrelMat} matrices={barrels.bodies} />
      <StaticInstances geometry={barrelFlowerGeo} material={flowerMat2} matrices={barrels.flowers} />
      <StaticInstances geometry={columnarGeo} material={cactusMat} matrices={columnars.trunks} />
      <StaticInstances geometry={columnarCapGeo} material={cactusMat} matrices={columnars.caps} />
    </>
  )
}
