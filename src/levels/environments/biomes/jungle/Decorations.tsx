import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '@/levels/environments/shared/types'
import { scatterNearTrack, settleOnGround, trackExtent } from '@/levels/environments/shared/trackScatter'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { mergePainted, painted, paintedBox } from '@/levels/environments/shared/paintedParts'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { createRng } from '@/utils/rng'
import { bigLeaves, colonnade, grove, headsByTheRide, hidesRope, onTemple, PATH_COLUMNS, undergrowth, vineGates } from './jungleLayout'
import { fallenGiant } from './fallenGiant'
import { stranglerFig } from './stranglerFig'
import { withLeafShade } from './jungleShaders'
import {
  fallenWood,
  fernGeometry,
  giantGeometry,
  headGeometry,
  MOSS,
  rockGeometry,
  shrubGeometry,
  slopeMatrix,
  STONE,
  STONE_DARK,
  vinesGeometry,
} from './jungleProps'
import { useDispose } from '../../shared/useDispose'

/** A broken column, unit radius and about four high: a mossy drum on a plinth, its top snapped off at a slant. */
function columnGeometry(): THREE.BufferGeometry {
  // Sheared, so it ends in a slanted break; the plinth hides its foot.
  const shaft = new THREE.CylinderGeometry(0.8, 0.9, 3.5, 9).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0.35, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1))
  return mergePainted([
    paintedBox(STONE_DARK, [0, 0.3, 0], [2.2, 0.6, 2.2]),
    painted(shaft, (_x, y) => (y > 1.2 ? MOSS : STONE), [0, 2.05, 0]),
  ])
}

/** Each leaf colour's brightness and warmth varied a little, so a field of one fern doesn't read as tiles. */
function leafTints(count: number, rng: () => number, bright = 0.75): THREE.Color[] {
  return Array.from({ length: count }, () => {
    const k = bright * (1 + rng() * 0.6)
    return new THREE.Color(k * (0.9 + rng() * 0.2), k, k * (0.8 + rng() * 0.2))
  })
}

/** The jungle round the ride (#870): undergrowth, stone, giants, vines and broken columns, seven draws, placed by `jungleLayout.ts`. */
export default function JungleDecorations({ groundFn, track }: BiomeDecorationsProps) {
  const [a, placed] = useMemo(() => {
    const ruinRng = createRng(8702)
    const points = scatterNearTrack({
      count: 120,
      track,
      heightFn: groundFn,
      minDist: 50,
      maxDist: 600,
      maxRadius: trackExtent(track) * 1.5,
      maxSlope: Math.PI / 7,
      bias: 1.8,
      rng: ruinRng,
    }).filter((p) => !onTemple(p.x, p.z))
    const columns = settleOnGround(points, groundFn, { count: 36, scaleRange: [9, 16], footprint: 1.1, height: 4, sink: 0.2, maxBury: 0.4, rng: ruinRng })
    const rng = createRng(8707)
    const u = undergrowth(track, groundFn)
    const fig = stranglerFig(track, groundFn)
    const gates = [...vineGates(track, groundFn), fig]
    const fallen = fallenGiant(track, groundFn)
    const big = bigLeaves(track, groundFn)
    const bigShrubs = big.filter((_, i) => i % 4 === 0)
    const bigFerns = big.filter((_, i) => i % 4)
    const spin = () => rng() * Math.PI * 2
    const giants = [
      ...u.giants.map((p) => yawScaleMatrix({ x: p.x, y: p.y - 2, z: p.z }, spin(), 55 + rng() * 35)).filter((_, i) => !hidesRope(u.giants[i])),
      ...[...gates.flatMap((g) => g.giants), ...grove(track, groundFn)].map((p) => yawScaleMatrix(p, p.yaw, p.scale)),
    ]
    const [leaves, fronds] = [false, true].map((leaflets) => withLeafShade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), leaflets))
    return [
      {
        column: columnGeometry(),
        fern: fernGeometry(),
        shrub: shrubGeometry(),
        giant: giantGeometry(),
        rock: rockGeometry(),
        head: headGeometry(),
        vines: mergePainted([vinesGeometry([...gates, { ropes: [], strands: fallen.strands }], fig.limbs), ...fallenWood(fallen)]),
        stone: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true }),
        leaves,
        fronds,
      },
      {
        columns: [
          ...columns.map((p) => yawScaleMatrix(p, ruinRng() * Math.PI * 2, p.scale)),
          ...colonnade(track, groundFn).map((p) => yawScaleMatrix(p, p.yaw, p.scale).multiply(new THREE.Matrix4().makeScale(1, p.height / p.scale, 1))),
          ...PATH_COLUMNS.map(([x, z]) => yawScaleMatrix({ x, y: groundFn(x, z), z }, x, 4.5)),
        ],
        heads: headsByTheRide(track, groundFn),
        ferns: [
          ...u.ferns.map((p) => slopeMatrix(p, groundFn, spin(), 7 + rng() * 7, 0.7, 0.06)),
          ...bigFerns.map((p) => slopeMatrix(p, groundFn, p.yaw, p.scale, 0.7, 0.06)),
        ],
        fernTints: leafTints(u.ferns.length + bigFerns.length, rng),
        shrubs: [
          ...u.shrubs.map((p) => slopeMatrix(p, groundFn, spin(), 8 + rng() * 9, 0.5, 0.15)),
          ...bigShrubs.map((p) => slopeMatrix(p, groundFn, p.yaw, p.scale * 0.7, 0.5, 0.15)),
          ...[...fig.leaves, ...fallen.leaves].map((p) => yawScaleMatrix(p, p.yaw, p.scale)),
        ],
        shrubTints: [...leafTints(u.shrubs.length + bigShrubs.length, rng), ...leafTints(fig.leaves.length + fallen.leaves.length, rng, 1.35)],
        rocks: u.rocks.map((p) => slopeMatrix(p, groundFn, spin(), 9 + rng() * 14, 0.6, 0.35)),
        giants: [...giants, ...u.saplings.map((p) => yawScaleMatrix(p, spin(), 11 + rng() * 8))],
      },
    ]
  }, [groundFn, track])

  useDispose(a)

  return (
    <>
      <StaticInstances matrices={placed.columns} geometry={a.column} material={a.stone} />
      <StaticInstances placements={placed.heads} geometry={a.head} material={a.stone} />
      <StaticInstances matrices={placed.rocks} geometry={a.rock} material={a.stone} />
      <StaticInstances matrices={placed.ferns} colors={placed.fernTints} geometry={a.fern} material={a.fronds} />
      <StaticInstances matrices={placed.shrubs} colors={placed.shrubTints} geometry={a.shrub} material={a.leaves} />
      <StaticInstances matrices={placed.giants} geometry={a.giant} material={a.leaves} />
      <mesh geometry={a.vines} material={a.leaves} />
    </>
  )
}
