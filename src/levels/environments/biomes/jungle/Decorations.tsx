import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '@/levels/environments/shared/types'
import { scatterNearTrack, settleOnGround, trackExtent } from '@/levels/environments/shared/trackScatter'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { createRng } from '@/utils/rng'
import { ruinsByTheRide, STAIR_RUN, undergrowth, vineGates } from './jungleLayout'
import {
  fernGeometry,
  giantGeometry,
  headGeometry,
  MOSS,
  rockGeometry,
  shrubGeometry,
  slopeMatrix,
  stairGeometry,
  stairMatrix,
  STONE,
  STONE_DARK,
  vinesGeometry,
} from './jungleProps'

/** A broken column, unit radius and about four high: a mossy drum on a plinth, its top snapped off at a slant. */
function columnGeometry(): THREE.BufferGeometry {
  const shaft = new THREE.CylinderGeometry(0.8, 0.9, 3.2, 9, 1)
  const top = shaft.attributes.position
  for (let i = 0; i < top.count; i++) if (top.getY(i) > 0) top.setY(i, top.getY(i) + top.getX(i) * 0.35)
  return mergePainted([
    painted(new THREE.BoxGeometry(2.2, 0.6, 2.2), STONE_DARK, [0, 0.3, 0]),
    paintedAt(shaft, (_x, y) => (y > 1.2 ? MOSS : STONE), pose([0, 2.2, 0])),
    painted(new THREE.TorusGeometry(0.88, 0.12, 4, 9), MOSS, [0, 1.2, 0], [Math.PI / 2, 0, 0]),
  ])
}

/** A fallen block, unit high: a dressed stone with a moss cap. */
function blockGeometry(): THREE.BufferGeometry {
  return paintedAt(new THREE.BoxGeometry(1.8, 1, 1.2), (_x, y) => (y > 0.45 ? MOSS : STONE_DARK), pose([0, 0.5, 0], [0, 0, 0.08]))
}

/** Each leaf colour's brightness and warmth varied a little, so a field of one fern doesn't read as tiles. */
function leafTints(count: number, rng: () => number): THREE.Color[] {
  return Array.from({ length: count }, () => {
    const k = 0.75 + rng() * 0.45
    return new THREE.Color(k * (0.9 + rng() * 0.2), k, k * (0.8 + rng() * 0.2))
  })
}

/**
 * The jungle round the ride (#870, #1193): ferns and broadleaf clumps over the trench walls, wet stone breaking up the
 * turf, buttressed giants by the rails with vines slung between them over the rider, and the ruins: broken columns,
 * fallen blocks, half-buried heads and stairs up the walls. Placement is `jungleLayout.ts`'s; eight draws.
 */
export default function JungleDecorations({ groundFn, track }: BiomeDecorationsProps) {
  const geos = useMemo(
    () => ({
      column: columnGeometry(),
      block: blockGeometry(),
      fern: fernGeometry(),
      shrub: shrubGeometry(),
      giant: giantGeometry(),
      rock: rockGeometry(),
      head: headGeometry(),
      stair: stairGeometry(STAIR_RUN),
    }),
    [],
  )
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true }), [])
  const leaves = useMemo(
    () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }),
    [],
  )

  const ruins = useMemo(() => {
    const rng = createRng(8702)
    const points = scatterNearTrack({
      count: 300,
      track,
      heightFn: groundFn,
      minDist: 50,
      maxDist: 600,
      maxRadius: trackExtent(track) * 1.5,
      maxSlope: Math.PI / 7,
      bias: 1.8,
      rng,
    })
    const columns = settleOnGround(points.slice(0, 120), groundFn, { count: 36, scaleRange: [9, 16], footprint: 1.1, height: 4, sink: 0.2, maxBury: 0.4, rng })
    const blocks = settleOnGround(points.slice(120), groundFn, { count: 60, scaleRange: [10, 22], footprint: 1, height: 1, sink: 0.25, maxBury: 0.5, rng })
    const place = (props: typeof columns) => props.map((p) => yawScaleMatrix(p, rng() * Math.PI * 2, p.scale))
    const { heads, stairs } = ruinsByTheRide(track, groundFn)
    return {
      columns: place(columns),
      blocks: place(blocks),
      heads: heads.map((p) => yawScaleMatrix(p, p.yaw, p.scale)),
      stairs: stairs.map(stairMatrix),
    }
  }, [groundFn, track])

  const { flora, vines } = useMemo(() => {
    const rng = createRng(8707)
    const u = undergrowth(track, groundFn)
    const gates = vineGates(track, groundFn)
    const spin = () => rng() * Math.PI * 2
    const giants = [
      ...u.giants.map((p) => yawScaleMatrix({ x: p.x, y: p.y - 2, z: p.z }, spin(), 55 + rng() * 35)),
      ...gates.flatMap((g) => g.giants.map((p) => yawScaleMatrix(p, p.yaw, p.scale))),
    ]
    return {
      flora: {
        ferns: u.ferns.map((p) => slopeMatrix(p, groundFn, spin(), 7 + rng() * 7, 0.7, 0.06)),
        fernTints: leafTints(u.ferns.length, rng),
        shrubs: u.shrubs.map((p) => slopeMatrix(p, groundFn, spin(), 8 + rng() * 9, 0.5, 0.15)),
        shrubTints: leafTints(u.shrubs.length, rng),
        rocks: u.rocks.map((p) => slopeMatrix(p, groundFn, spin(), 9 + rng() * 14, 0.6, 0.35)),
        giants,
      },
      vines: vinesGeometry(gates),
    }
  }, [groundFn, track])

  useEffect(
    () => () => {
      for (const g of Object.values(geos)) g.dispose()
      stone.dispose()
      leaves.dispose()
    },
    [geos, stone, leaves],
  )
  useEffect(() => () => vines.dispose(), [vines])

  return (
    <>
      <StaticInstances matrices={ruins.columns} geometry={geos.column} material={stone} />
      <StaticInstances matrices={ruins.blocks} geometry={geos.block} material={stone} />
      <StaticInstances matrices={ruins.heads} geometry={geos.head} material={stone} />
      <StaticInstances matrices={ruins.stairs} geometry={geos.stair} material={stone} />
      <StaticInstances matrices={flora.rocks} geometry={geos.rock} material={stone} />
      <StaticInstances matrices={flora.ferns} colors={flora.fernTints} geometry={geos.fern} material={leaves} />
      <StaticInstances matrices={flora.shrubs} colors={flora.shrubTints} geometry={geos.shrub} material={leaves} />
      <StaticInstances matrices={flora.giants} geometry={geos.giant} material={leaves} />
      <mesh geometry={vines} material={leaves} />
    </>
  )
}
