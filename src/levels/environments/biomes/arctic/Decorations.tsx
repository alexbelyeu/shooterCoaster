import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { createRng } from '@/utils/rng'
import IceCrystals from './IceCrystals'
import SnowDrifts from './SnowDrifts'
import { createWaveMaterial, frozenWave } from './frozenWave'
import { POND_MAX_RADIUS, arcticSites } from './decorationSites'
import { roundCaster, type ShadowCaster } from '../../shared/contactShadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { pose } from '../../shared/paintedParts'
import { flatOnGround } from '../../shared/yawScaleMatrix'
import { useDispose } from '../../shared/useDispose'

/** The ice column's base radius (scale 1), which its contact shadow reads too. */
const COLUMN_BASE_RADIUS = 4

function iceColumnGeometry() {
  const points: THREE.Vector2[] = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    points.push(new THREE.Vector2(COLUMN_BASE_RADIUS * (1 - t * 0.7) + Math.sin(t * 6) * 0.3, t * 60))
  }
  return new THREE.LatheGeometry(points, 10)
}

export default function ArcticDecorations(props: BiomeDecorationsProps) {
  const { heightFn, groundFn, track, atmosphere } = props
  const sites = useMemo(() => arcticSites(track, heightFn), [track, heightFn])

  const assets = useMemo(() => ({
    boulderGeo: new THREE.DodecahedronGeometry(1, 0),
    boulderMat: new THREE.MeshPhongMaterial({ color: '#d8e0e8', flatShading: true }),
    columnGeo: iceColumnGeometry(),
    columnMat: new THREE.MeshPhongMaterial({ color: '#b0d8f0', flatShading: true, transparent: true, opacity: 0.7 }),
    pondGeo: new THREE.CircleGeometry(1, 24),
    pondMat: new THREE.MeshPhongMaterial({
      color: '#88bbdd', emissive: '#304858', emissiveIntensity: 0.2, flatShading: true, transparent: true, opacity: 0.6, side: THREE.DoubleSide,
    }),
  }), [])
  const wave = useMemo(() => frozenWave(groundFn), [groundFn])
  const waveMat = useMemo(() => createWaveMaterial(atmosphere), [atmosphere])
  useDispose(assets, wave, waveMat)

  const { boulders, columns, ponds, casters } = useMemo(() => {
    const boulderRng = createRng(2413)
    const columnRng = createRng(2414)
    const pondRng = createRng(2415)
    const casters: ShadowCaster[] = []
    return {
      casters,
      boulders: sites.boulders.map((p) => {
        const s = 4 + boulderRng() * 12
        casters.push(roundCaster(p.x, p.z, s * 0.85, 0.4, 0.8))
        return pose([p.x, p.y + s * 0.3, p.z], [boulderRng() * 0.5, boulderRng() * Math.PI * 2, boulderRng() * 0.5], [s, s * 0.7, s])
      }),
      columns: sites.columns.map((p) => {
        const s = 0.5 + columnRng()
        // Translucent ice: a lighter shadow.
        casters.push(roundCaster(p.x, p.z, COLUMN_BASE_RADIUS * s, 0.3, 1.2))
        return pose([p.x, p.y + 30 * s, p.z], [0, 0, 0], [s, s, s])
      }),
      ponds: sites.ponds.map((p) => {
        const s = 15 + pondRng() * (POND_MAX_RADIUS - 15)
        return pose([p.x, p.y + 0.5, p.z], flatOnGround(pondRng() * Math.PI * 2), [s, s * (0.6 + pondRng() * 0.4), 1])
      }),
    }
  }, [sites])
  useContactShadows(casters)

  return (
    <>
      <IceCrystals {...props} />
      <SnowDrifts {...props} />
      <mesh geometry={wave} material={waveMat} />
      <StaticInstances geometry={assets.boulderGeo} material={assets.boulderMat} matrices={boulders} />
      <StaticInstances geometry={assets.columnGeo} material={assets.columnMat} matrices={columns} />
      <StaticInstances geometry={assets.pondGeo} material={assets.pondMat} matrices={ponds} />
    </>
  )
}
