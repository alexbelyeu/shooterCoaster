import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '@/levels/environments/shared/types'
import type { HeightFunction } from '@/utils/terrainNoise'
import { scatterNearTrack, settleOnGround, trackExtent } from '@/levels/environments/shared/trackScatter'
import StaticInstances from '@/levels/environments/shared/StaticInstances'
import { mergePainted, painted, paintedAt, pose } from '@/levels/environments/shared/paintedParts'
import { yawScaleMatrix } from '@/levels/environments/shared/yawScaleMatrix'
import { createRng } from '@/utils/rng'
import { onTemple, ruinsByTheRide, STAIR_RUN, undergrowth, vineGates } from './jungleLayout'
import { withLeafShade } from './jungleShaders'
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
import { JUNGLE_LEVEL_WALLS } from './jungleLevel'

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

/** Each course of a ruin wall's masonry, how far its stones go under the lowest ground beneath them, and back from its face. */
const COURSE = 34
const BURY = 40
const DEPTH = 30

/**
 * The standing ruin walls the temple spiders swarm on (`walls.ts` `RUINS`): each its wall's face, five stacks of courses
 * broken off at slightly different heights, never under the face's top margin the spiders crawl to. A wall stands `sink`
 * under the highest ground at its face (`walls.ts`), so each stack reaches `BURY` under the lowest ground beneath it.
 * One geometry.
 */
function ruinWallsGeometry(groundFn: HeightFunction): THREE.BufferGeometry {
  const rng = createRng(8703)
  const basis = new THREE.Matrix4()
  const stacks = 5
  const parts: THREE.BufferGeometry[] = []
  for (const wall of JUNGLE_LEVEL_WALLS) {
    if (!wall.id.startsWith('ruin')) continue
    const { origin: o, right: r, up: u, width, height } = wall
    const out = new THREE.Vector3(r.y * u.z - r.z * u.y, r.z * u.x - r.x * u.z, r.x * u.y - r.y * u.x)
    basis.makeBasis(new THREE.Vector3(r.x, r.y, r.z), new THREE.Vector3(u.x, u.y, u.z), out).setPosition(o.x, o.y, o.z)
    const w = width / stacks
    for (let k = 0; k < stacks; k++) {
      let low = o.y
      for (let j = 0; j <= 4; j++) {
        const along = w * (k + j / 4)
        for (const back of [0, DEPTH]) low = Math.min(low, groundFn(o.x + r.x * along - out.x * back, o.z + r.z * along - out.z * back))
      }
      const bury = o.y - low + BURY
      const top = height * (0.9 + 0.1 * rng()) + bury
      const courses = Math.ceil(top / COURSE)
      const stack = new THREE.BoxGeometry(w + 2, top, DEPTH, 1, courses, 1)
      const shade = rng() < 0.5 ? 0 : 1
      const paint = (_x: number, y: number) => {
        if (y > top / 2 - 6) return MOSS
        return (Math.floor((y + top / 2) / COURSE) + shade) % 2 ? STONE : STONE_DARK
      }
      const at = pose([w * (k + 0.5), top / 2 - bury, -DEPTH / 2 + (rng() - 0.5) * 4])
      parts.push(paintedAt(stack, paint, basis.clone().multiply(at)))
    }
  }
  return mergePainted(parts)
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
 * fallen blocks, half-buried heads, stairs up the walls and the standing ruin walls the temple spiders swarm on. The
 * leaves soft-shaded with a leaf grain, the ferns' fronds cut into leaflets (#2014). Placement is `jungleLayout.ts`'s
 * (the walls `walls.ts`'s); ten draws.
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
      count: 300,
      track,
      heightFn: groundFn,
      minDist: 50,
      maxDist: 600,
      maxRadius: trackExtent(track) * 1.5,
      maxSlope: Math.PI / 7,
      bias: 1.8,
      rng,
    }).filter((p) => !onTemple(p.x, p.z))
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
      fronds.dispose()
    },
    [geos, stone, leaves, fronds],
  )
  useEffect(() => () => vines.dispose(), [vines])
  const ruinWalls = useMemo(() => ruinWallsGeometry(groundFn), [groundFn])
  useEffect(() => () => ruinWalls.dispose(), [ruinWalls])

  return (
    <>
      <StaticInstances matrices={ruins.columns} geometry={geos.column} material={stone} />
      <StaticInstances matrices={ruins.blocks} geometry={geos.block} material={stone} />
      <StaticInstances matrices={ruins.heads} geometry={geos.head} material={stone} />
      <mesh geometry={ruinWalls} material={stone} />
      <StaticInstances matrices={ruins.stairs} geometry={geos.stair} material={stone} />
      <StaticInstances matrices={flora.rocks} geometry={geos.rock} material={stone} />
      <StaticInstances matrices={flora.ferns} colors={flora.fernTints} geometry={geos.fern} material={fronds} />
      <StaticInstances matrices={flora.shrubs} colors={flora.shrubTints} geometry={geos.shrub} material={leaves} />
      <StaticInstances matrices={flora.giants} geometry={geos.giant} material={leaves} />
      <mesh geometry={vines} material={leaves} />
    </>
  )
}
