import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '@/levels/environments/shared/types'
import { scatterNearTrack, settleOnGround, trackExtent } from '@/levels/environments/shared/trackScatter'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { createRng } from '@/utils/rng'
import { headsByTheRide, onTemple, undergrowth, vineGates } from './jungleLayout'
import { stranglerFig } from './stranglerFig'
import { withLeafShade } from './jungleShaders'
import {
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
import { JUNGLE_LEVEL_WALLS } from './jungleLevel'
import { useDispose } from '../../shared/useDispose'

/** A broken column, unit radius and about four high: a mossy drum on a plinth, its top snapped off at a slant. */
function columnGeometry(): THREE.BufferGeometry {
  const shaft = new THREE.CylinderGeometry(0.8, 0.9, 3.2, 9, 1)
  const top = shaft.attributes.position
  for (let i = 0; i < top.count; i++) if (top.getY(i) > 0) top.setY(i, top.getY(i) + top.getX(i) * 0.35)
  return mergePainted([
    painted(new THREE.BoxGeometry(2.2, 0.6, 2.2), STONE_DARK, [0, 0.3, 0]),
    paintedAt(shaft, (_x, y) => (y > 1.2 ? MOSS : STONE), pose([0, 2.2, 0])),
  ])
}

/** Each course of a ruin wall's masonry, how far its stones go down behind its foot (a hillside falls away along it), and back from its face. */
const COURSE = 34
const BURY = 260
const DEPTH = 30

/**
 * The standing ruin walls the temple spiders swarm on (`walls.ts` `RUINS`): each its wall's face, five stacks of courses
 * broken off at slightly different heights, never under the face's top margin the spiders crawl to. A wall stands `sink`
 * under the highest ground at its face (`walls.ts`), so each stack runs `BURY` on down into the hillside.
 * One geometry.
 */
function ruinWallsGeometry(): THREE.BufferGeometry {
  const rng = createRng(8703)
  const stacks = 5
  const parts: THREE.BufferGeometry[] = []
  for (const wall of JUNGLE_LEVEL_WALLS) {
    if (!wall.id.startsWith('ruin')) continue
    const { origin, right, width, height } = wall
    const basis = pose([origin.x, origin.y, origin.z], [0, Math.atan2(-right.z, right.x), 0])
    const w = width / stacks
    for (let k = 0; k < stacks; k++) {
      const top = height * (0.9 + 0.1 * rng()) + BURY
      const courses = Math.ceil(top / COURSE)
      const stack = new THREE.BoxGeometry(w + 2, top, DEPTH, 1, courses, 1)
      const shade = rng() < 0.5 ? 0 : 1
      const paint = (_x: number, y: number) => {
        if (y > top / 2 - 6) return MOSS
        return (Math.floor((y + top / 2) / COURSE) + shade) % 2 ? STONE : STONE_DARK
      }
      const at = pose([w * (k + 0.5), top / 2 - BURY, -DEPTH / 2 + (rng() - 0.5) * 4])
      parts.push(paintedAt(stack, paint, basis.clone().multiply(at)))
    }
  }
  return mergePainted(parts)
}

/** Each leaf colour's brightness and warmth varied a little, so a field of one fern doesn't read as tiles. */
function leafTints(count: number, rng: () => number, bright = 0.75): THREE.Color[] {
  return Array.from({ length: count }, () => {
    const k = bright * (1 + rng() * 0.6)
    return new THREE.Color(k * (0.9 + rng() * 0.2), k, k * (0.8 + rng() * 0.2))
  })
}

/**
 * The jungle round the ride (#870, #1193): ferns and broadleaf clumps over the trench walls, wet stone breaking up the
 * turf, buttressed giants by the rails with vines slung between them over the rider, the strangler fig the lift climbs
 * through (#2421), and the ruins: broken columns, half-buried heads and the standing ruin walls the temple spiders swarm on.
 * The leaves soft-shaded with a leaf grain, the ferns' fronds cut into leaflets (#2014). Placement is `jungleLayout.ts`'s
 * (the walls `walls.ts`'s); eight draws.
 */
export default function JungleDecorations({ groundFn, track }: BiomeDecorationsProps) {
  const geos = useMemo(
    () => ({
      column: columnGeometry(),
      fern: fernGeometry(),
      shrub: shrubGeometry(),
      giant: giantGeometry(),
      rock: rockGeometry(),
      head: headGeometry(),
    }),
    [],
  )
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true }), [])
  const leaves = useMemo(
    () => withLeafShade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })),
    [],
  )
  const fronds = useMemo(
    () => withLeafShade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), true),
    [],
  )

  const ruins = useMemo(() => {
    const rng = createRng(8702)
    const points = scatterNearTrack({
      count: 120,
      track,
      heightFn: groundFn,
      minDist: 50,
      maxDist: 600,
      maxRadius: trackExtent(track) * 1.5,
      maxSlope: Math.PI / 7,
      bias: 1.8,
      rng,
    }).filter((p) => !onTemple(p.x, p.z))
    const columns = settleOnGround(points, groundFn, { count: 36, scaleRange: [9, 16], footprint: 1.1, height: 4, sink: 0.2, maxBury: 0.4, rng })
    return {
      columns: columns.map((p) => yawScaleMatrix(p, rng() * Math.PI * 2, p.scale)),
      heads: headsByTheRide(track, groundFn).map((p) => yawScaleMatrix(p, p.yaw, p.scale)),
    }
  }, [groundFn, track])

  const { flora, vines } = useMemo(() => {
    const rng = createRng(8707)
    const u = undergrowth(track, groundFn)
    const fig = stranglerFig(track, groundFn)
    const gates = [...vineGates(track, groundFn), fig]
    const spin = () => rng() * Math.PI * 2
    const giants = [
      ...u.giants.map((p) => yawScaleMatrix({ x: p.x, y: p.y - 2, z: p.z }, spin(), 55 + rng() * 35)),
      ...gates.flatMap((g) => g.giants.map((p) => yawScaleMatrix(p, p.yaw, p.scale))),
    ]
    return {
      flora: {
        ferns: u.ferns.map((p) => slopeMatrix(p, groundFn, spin(), 7 + rng() * 7, 0.7, 0.06)),
        fernTints: leafTints(u.ferns.length, rng),
        shrubs: [
          ...u.shrubs.map((p) => slopeMatrix(p, groundFn, spin(), 8 + rng() * 9, 0.5, 0.15)),
          ...fig.leaves.map((p) => yawScaleMatrix(p, p.yaw, p.scale)),
        ],
        shrubTints: [...leafTints(u.shrubs.length, rng), ...leafTints(fig.leaves.length, rng, 1.35)],
        rocks: u.rocks.map((p) => slopeMatrix(p, groundFn, spin(), 9 + rng() * 14, 0.6, 0.35)),
        giants,
      },
      vines: vinesGeometry(gates, fig.limbs),
    }
  }, [groundFn, track])

  useDispose(geos, stone, leaves, fronds, vines)
  const ruinWalls = useMemo(() => ruinWallsGeometry(), [])
  useDispose(ruinWalls)

  return (
    <>
      <StaticInstances matrices={ruins.columns} geometry={geos.column} material={stone} />
      <StaticInstances matrices={ruins.heads} geometry={geos.head} material={stone} />
      <mesh geometry={ruinWalls} material={stone} />
      <StaticInstances matrices={flora.rocks} geometry={geos.rock} material={stone} />
      <StaticInstances matrices={flora.ferns} colors={flora.fernTints} geometry={geos.fern} material={fronds} />
      <StaticInstances matrices={flora.shrubs} colors={flora.shrubTints} geometry={geos.shrub} material={leaves} />
      <StaticInstances matrices={flora.giants} geometry={geos.giant} material={leaves} />
      <mesh geometry={vines} material={leaves} />
    </>
  )
}
