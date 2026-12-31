import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import {
  FLAG_DROP,
  FLAG_SPACING,
  PALETTE,
  PATH_HALF_WIDTH,
  type PathRow,
  type Pole,
  type ThemeParkLayout,
  type Wire,
  paletteColors,
  wirePoint,
} from './parkSpec'
import { type StallGeometry, buildStallGeometries, createStallMaterials } from './stallGeometry'
import StaticInstances from '../../shared/StaticInstances'
import { buildDotTexture, setLampGlow } from '../../shared/lampGlow'
import { geometryOf } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'
import { levelSeconds } from '@/core/gameClock'
import { CAROUSEL, lampReach } from './lampsOn.hot'

/** Above 1 so the bulbs clear the bloom threshold (the material is not tone-mapped). */
const BULB_GAIN = 2.4
const BULB_COLORS: readonly string[] = ['#fff2c0', '#ffd040', '#ff6a5a', '#7ad0ff', '#9cff8a']
const BULB_SIZE = 2.8
const WIRE_SEGMENTS = 12
/** The stalls' own light at night, from inside. */
const STALL_GLOW = 0.18

function StallVariant({
  geometry,
  stalls,
  neutralMat,
  accentMat,
}: {
  geometry: StallGeometry
  stalls: ThemeParkLayout['stalls']
  neutralMat: THREE.Material
  accentMat: THREE.Material
}) {
  const colors = useMemo(() => paletteColors(stalls.map((s) => s.color)), [stalls])
  return (
    <>
      <StaticInstances placements={stalls} geometry={geometry.neutral} material={neutralMat} />
      <StaticInstances placements={stalls} colors={colors} geometry={geometry.accent} material={accentMat} />
    </>
  )
}

/**
 * Poles of any heights from one geometry as tall as the tallest, each sunk into
 * the ground so its top lands where the layout wants it (no height scaling).
 */
function Poles({ poles, material }: { poles: Pole[]; material: THREE.Material }) {
  const height = useMemo(() => Math.max(1, ...poles.map((p) => p.height)), [poles])
  const geometry = useMemo(
    () => new THREE.CylinderGeometry(0.5, 0.7, height, 4, 1, true).translate(0, height / 2, 0),
    [height],
  )
  useDispose(geometry)
  const placements = useMemo(
    () => poles.map((p) => ({ x: p.x, y: p.y + p.height - height, z: p.z, yaw: 0 })),
    [poles, height],
  )
  return <StaticInstances placements={placements} geometry={geometry} material={material} />
}

function buildWireGeometry(wires: Wire[]): THREE.BufferGeometry {
  const position: number[] = []
  for (const w of wires) {
    for (let k = 0; k < WIRE_SEGMENTS; k++) position.push(...wirePoint(w, k / WIRE_SEGMENTS), ...wirePoint(w, (k + 1) / WIRE_SEGMENTS))
  }
  return geometryOf({ position })
}

function buildBulbGeometry(bulbs: number[], palette: readonly string[]): THREE.BufferGeometry {
  const lit = palette.map((c) => new THREE.Color(c).multiplyScalar(BULB_GAIN).toArray())
  return geometryOf({ position: bulbs, color: bulbs.map((_, i) => lit[Math.floor(i / 3) % lit.length][i % 3]) })
}

/** Each loop of rows as one strip, all in one geometry; a loop's last row joins its first. */
export function buildPathGeometry(loops: readonly PathRow[][]): THREE.BufferGeometry {
  const pos: number[] = []
  for (const rows of loops) for (let i = 0; i < rows.length; i++) {
    const a = rows[i]
    const b = rows[(i + 1) % rows.length]
    if (!a.open || !b.open) continue
    const edge = (r: PathRow, side: number) => {
      const off = (r.half ?? PATH_HALF_WIDTH) * side
      return [r.x + r.nx * off, r.y, r.z + r.nz * off]
    }
    // Both edges of a row share its Y so the strip never twists.
    pos.push(...edge(a, -1), ...edge(a, 1), ...edge(b, 1), ...edge(a, -1), ...edge(b, 1), ...edge(b, -1))
  }
  const g = geometryOf({ position: pos })
  g.computeVertexNormals()
  return g
}

function buildFlagGeometry(): THREE.BufferGeometry {
  const half = FLAG_SPACING * 0.42
  const g = geometryOf({ position: [-half, 0, 0, half, 0, 0, 0, -FLAG_DROP, 0] })
  g.computeVertexNormals()
  return g
}

/** The bulbs' order out from (`x`, `z`), and how far off each of them is. */
function bulbsOutFrom(bulbs: number[], x: number, z: number) {
  const away = Array.from({ length: bulbs.length / 3 }, (_, i) => Math.hypot(bulbs[i * 3] - x, bulbs[i * 3 + 2] - z))
  const order = away.map((_, i) => i).sort((a, b) => away[a] - away[b])
  return { order, away: order.map((i) => away[i]) }
}

type MidwayLayout = Pick<
  ThemeParkLayout,
  'stalls' | 'lightPoles' | 'buntingPoles' | 'lightWires' | 'buntingWires' | 'bulbs' | 'flags' | 'path'
> & { walks?: PathRow[][] }

/** Stalls, string lights, bunting and paths: static, one draw call per kind of piece (level 1's park and the title's, #454). */
interface MidwayProps {
  layout: MidwayLayout
  lampGlow?: number
  palette?: readonly string[]
  bulbColors?: readonly string[]
  /** Where the ride starts: its lamps come on from there as it goes (`lampsOn.hot.ts`); without it they are all lit. */
  litFrom?: { x: number; z: number }
}

/** `lampGlow` (the atmosphere's, #829) lights the bulbs harder and bigger and the stalls from inside at night; `palette` repaints the bunting, `bulbColors` the bulbs (#2653). */
export default function Midway({ layout, lampGlow = 0, palette = PALETTE, bulbColors = BULB_COLORS, litFrom }: MidwayProps) {
  const { stalls, lightPoles, buntingPoles, lightWires, buntingWires, bulbs, flags, path, walks } = layout

  const stallGeometries = useMemo(() => buildStallGeometries(), [])
  useDispose(stallGeometries)

  const assets = useMemo(() => {
    const bulbTex = buildDotTexture()
    return {
      ...createStallMaterials(),
      poleMat: new THREE.MeshPhongMaterial({ color: '#f4f0e8', flatShading: true }),
      wireGeo: buildWireGeometry([...lightWires, ...buntingWires]),
      wireMat: new THREE.LineBasicMaterial({ color: '#2a2a2a' }),
      bulbGeo: buildBulbGeometry(bulbs, bulbColors),
      bulbTex,
      bulbMat: new THREE.PointsMaterial({
        size: BULB_SIZE,
        vertexColors: true,
        map: bulbTex,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
      flagGeo: buildFlagGeometry(),
      flagMat: new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }),
      pathGeo: buildPathGeometry(walks ? [path, ...walks] : [path]),
      pathMat: new THREE.MeshLambertMaterial({
        color: '#e2cfa3',
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    }
  }, [lightWires, buntingWires, bulbs, path, walks, bulbColors])
  useDispose(assets)
  useEffect(() => {
    assets.bulbMat.color.setScalar(1 + 0.8 * lampGlow)
    assets.bulbMat.size = BULB_SIZE * (1 + 0.4 * lampGlow)
    setLampGlow(assets.neutral, STALL_GLOW * lampGlow)
    setLampGlow(assets.accent, STALL_GLOW * lampGlow)
  }, [assets, lampGlow])
  const run = useMemo(() => litFrom && bulbsOutFrom(bulbs, litFrom.x, litFrom.z), [bulbs, litFrom])
  useEffect(() => {
    if (run) assets.bulbGeo.setIndex(run.order)
  }, [assets, run])
  useFrame(() => {
    if (!run) return
    const reach = lampReach(levelSeconds())
    let lit = 0
    while (lit < run.away.length && run.away[lit] <= reach) lit++
    assets.bulbGeo.setDrawRange(0, lit)
    const stalls = STALL_GLOW * lampGlow * Math.min(1, reach / CAROUSEL.from)
    setLampGlow(assets.neutral, stalls)
    setLampGlow(assets.accent, stalls)
  })

  const byVariant = useMemo(
    () => stallGeometries.map((_, v) => stalls.filter((s) => s.variant === v)),
    [stallGeometries, stalls],
  )
  const flagColors = useMemo(() => paletteColors(flags.map((_, i) => i), palette), [flags, palette])

  return (
    <>
      {stallGeometries.map((geometry, v) => (
        <StallVariant
          key={v}
          geometry={geometry}
          stalls={byVariant[v]}
          neutralMat={assets.neutral}
          accentMat={assets.accent}
        />
      ))}
      <Poles poles={lightPoles} material={assets.poleMat} />
      <Poles poles={buntingPoles} material={assets.poleMat} />
      <StaticInstances placements={flags} colors={flagColors} geometry={assets.flagGeo} material={assets.flagMat} />
      <lineSegments geometry={assets.wireGeo} material={assets.wireMat} />
      <points geometry={assets.bulbGeo} material={assets.bulbMat} />
      {/* Drawn after the terrain it lies on; depthWrite off + polygon offset avoid z-fighting. */}
      <mesh geometry={assets.pathGeo} material={assets.pathMat} renderOrder={1} />
    </>
  )
}
