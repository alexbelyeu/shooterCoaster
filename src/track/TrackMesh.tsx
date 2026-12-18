import { useMemo, useContext, useEffect, useCallback } from 'react'
import * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import type { TrackCurve } from './curves/TrackCurve'
import { TerrainContext } from '@/levels/environments/TerrainContext'
import type { HeightFunction } from '@/utils/terrainNoise'
import {
  type TrackDimensions,
  LATTICE_PIXEL_FLOOR,
  RAIL_PIXEL_FLOOR,
  getTrackDimensions,
} from './trackDimensions'
import { trackViewportHeight, withMinThickness, withTrackHaze } from './minThickness'
import { withLegFade } from './legFade'
import { useWorld, type World } from '@/levels/environments/worlds'
import { buildArcTable, type ArcTable } from './arcLength'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { buildTrackGeometry } from './trackGeometry'
import {
  type TowerPlan,
  buildFootingGeometry,
  buildTowersGeometry,
  getTowerDims,
  planTowers,
  towerShadowCasters,
  towerWaterline,
} from './supportTowers'
import { useContactShadows } from '@/levels/environments/shared/ContactShadows'
import TrackTunnels from './TrackTunnels'
import RideMechanics from './RideMechanics'
import type { SpanIndexRange } from './BreakableRails'
import { breakableSpans, dropPieceLength, junctionOf, trackGaps } from './mechanics'
import type { RideMechanic } from '@/types/level'

interface TrackMeshProps {
  curve: TrackCurve
  segments?: number
  color1?: [number, number, number]
  color2?: [number, number, number]
  /** TrackParams.glow */
  glow?: number
  /** Structural dimensions; defaults to a scalar-20 (trackScale 1) coaster. */
  dims?: TrackDimensions
  /**
   * Height of the terrain as rendered (see createTerrainSurface). Footings sit on
   * this; defaults to the TerrainContext heightFn.
   */
  groundFn?: HeightFunction
  table: ArcTable
  /** The track's special mechanics (#699): their structures, and the rails left open over a jump's gap or a drop. */
  mechanics?: readonly RideMechanic[]
}

const DEFAULT_DIMS = getTrackDimensions({ scalar: 20 })
/** Footing pads stand this far proud of the visible ground. */
const FOOTING_LIFT = 0.5

/** Vertex-coloured steel, hazed and thinned with distance; `glow` adds the squared (≈ linear: dark rails stay dark) sRGB vertex colours as emissive. Caller disposes. */
function createTrackMaterial(glow: number, railShader?: World['railShader']): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 })
  if (glow > 0) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTrackGlow = { value: glow }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTrackGlow;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vColor.rgb * uTrackGlow;')
    }
    material.customProgramCacheKey = () => 'track-glow'
  }
  // The rails turn to stone with the hall under the Medusa's stare (#1395): only the gym's world sets a `railShader`.
  const hazed = withTrackHaze(withMinThickness(material, RAIL_PIXEL_FLOOR))
  return railShader ? railShader(hazed) : hazed
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()
const _yAxis = new THREE.Vector3(0, 1, 0)

/** Lattice towers (one merged mesh, `buildTowersGeometry`) + footing pads. */
function SupportTowers({
  curve,
  table,
  dims,
  groundFn,
  gaps,
}: {
  curve: TrackCurve
  table: ArcTable
  dims: TrackDimensions
  groundFn?: HeightFunction
  gaps: readonly (readonly [number, number])[]
}) {
  const heightFn = useContext(TerrainContext)
  const plan: TowerPlan = useMemo(
    () => planTowers(curve, table, dims, heightFn, groundFn ?? heightFn, gaps),
    [curve, table, dims, heightFn, groundFn, gaps],
  )
  useContactShadows(useMemo(() => towerShadowCasters(plan), [plan]))

  const td = useMemo(() => getTowerDims(dims), [dims])
  const towersGeom = useMemo(() => buildTowersGeometry(td, plan), [plan, td])
  const footingGeom = useMemo(() => buildFootingGeometry(), [])
  const { towerHaze: haze, TowerFoam } = useWorld().biome
  const waterline = useMemo(() => (TowerFoam ? towerWaterline(td, plan, 0) : []), [TowerFoam, td, plan])
  const steel = useMemo(() => {
    const hazed = withTrackHaze(
      withMinThickness(
        new THREE.MeshStandardMaterial({ color: '#8b939c', roughness: 0.5, metalness: 0.45 }),
        LATTICE_PIXEL_FLOOR,
      ),
    )
    return haze ? withLegFade(hazed, haze) : hazed
  }, [haze])
  const concrete = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#a39d92', roughness: 0.95, metalness: 0 }),
    [],
  )

  useEffect(() => () => towersGeom?.dispose(), [towersGeom])
  useEffect(
    () => () => {
      footingGeom.dispose()
      steel.dispose()
      concrete.dispose()
    },
    [footingGeom, steel, concrete],
  )

  // A foot down in the haze has no pad (`BiomeDefinition.towerHaze`)
  const padded = useCallback((f: { y: number }) => !haze || f.y > haze.y, [haze])
  const footingCount = plan.towers.reduce((n, t) => n + t.feet.filter(padded).length, 0)
  const setFootingRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return
      let i = 0
      for (const t of plan.towers) {
        _q.setFromAxisAngle(_yAxis, t.yaw)
        for (const f of t.feet) {
          if (!padded(f)) continue
          _p.set(f.x, f.y + FOOTING_LIFT, f.z)
          _s.set(f.size, f.y + FOOTING_LIFT - f.bottom, f.size)
          mesh.setMatrixAt(i++, _m.compose(_p, _q, _s))
        }
      }
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    },
    [plan, padded],
  )

  if (!towersGeom) return null

  return (
    <>
      <mesh name="track-towers" geometry={towersGeom} material={steel} />
      <instancedMesh
        name="track-footings"
        key={footingGeom.uuid + footingCount} ref={setFootingRef} args={[footingGeom, concrete, footingCount]} />
      {TowerFoam && waterline.length > 0 && <TowerFoam legs={waterline} />}
    </>
  )
}

export default function TrackMesh({
  curve,
  segments = 1000,
  color1 = [1, 1, 1],
  color2 = [1, 1, 0],
  glow = 0,
  dims = DEFAULT_DIMS,
  groundFn,
  table,
  mechanics,
}: TrackMeshProps) {
  const gaps = useMemo(() => trackGaps(mechanics, table.length, dropPieceLength(dims.eyeHeight)), [mechanics, table, dims])
  const { railShader, breakableRails } = useWorld()
  const breakable = useMemo(() => (breakableRails ? breakableSpans(mechanics) : []), [breakableRails, mechanics])
  const { geometry, spanRanges } = useMemo(() => {
    const main = buildTrackGeometry(curve, table, dims, segments, color1, color2, gaps)
    // A breakable jump's rails (#1498) follow the main track's in its index, a range each, collapsed once it is broken.
    const spans = breakable.map((s) => breakableRails!.build(curve, table, dims, segments, color1, color2, s.from * table.length, s.to * table.length))
    let start = main.getIndex()!.count
    const spanRanges: SpanIndexRange[] = spans.map((g) => {
      const count = g.getIndex()!.count
      start += count
      return { start: start - count, count }
    })
    // A junction's branch (#702) is more rails beside the main track's, in the same mesh (no extra draw call), at half
    // the main track's ring density: a short, gentle stretch, kept inside the level's triangle budget.
    const branches = (mechanics ?? []).flatMap((m) => {
      if (m.kind !== 'junction') return []
      const { branch } = junctionOf(curve, m)
      const branchTable = buildArcTable(branch, 1024)
      const rings = Math.max(16, Math.ceil((segments * branchTable.length) / table.length / 2))
      return [buildTrackGeometry(branch, branchTable, dims, rings, color1, color2)]
    })
    if (!branches.length && !spans.length) return { geometry: main, spanRanges }
    const merged = mergeGeometries([main, ...spans, ...branches])
    main.dispose()
    for (const g of [...spans, ...branches]) g.dispose()
    if (!merged) throw new Error('track branch geometry merge failed')
    merged.computeBoundingSphere()
    return { geometry: merged, spanRanges }
  }, [curve, table, dims, segments, color1, color2, gaps, mechanics, breakable])

  const material = useMemo(() => createTrackMaterial(glow, railShader), [glow, railShader])
  const heightFn = useContext(TerrainContext)
  const tunnelGround = groundFn ?? heightFn

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])

  const viewportHeight = useThree((s) => s.size.height * s.viewport.dpr)
  useEffect(() => {
    trackViewportHeight.value = Math.max(1, viewportHeight)
  }, [viewportHeight])

  return (
    <>
      <mesh name="track" geometry={geometry} material={material} />
      {breakableRails && breakable.length > 0 && <breakableRails.Mount geometry={geometry} spans={breakable} ranges={spanRanges} />}
      <SupportTowers curve={curve} table={table} dims={dims} groundFn={groundFn} gaps={gaps} />
      {mechanics?.length ? (
        <RideMechanics curve={curve} table={table} mechanics={mechanics} dims={dims} color1={color1} color2={color2} trackMaterial={material} />
      ) : null}
      {table.tunnels?.length ? (
        <TrackTunnels curve={curve} table={table} trackScale={dims.trackScale} color1={color1} color2={color2} groundFn={tunnelGround} />
      ) : null}
    </>
  )
}
