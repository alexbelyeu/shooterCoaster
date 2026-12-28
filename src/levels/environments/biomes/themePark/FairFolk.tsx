import { useMemo } from 'react'
import * as THREE from 'three'
import StaticInstances from '../../shared/StaticInstances'
import { paintedBox } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'
import { FLOWERS, PLAIN, SHIRTS, SKINS, buildPersonGeometry } from './crowd'
import type { Placement, Visitor } from './parkSpec'

interface FiguresProps {
  visitors: readonly Visitor[]
  geometry: ReturnType<typeof buildPersonGeometry>
  /** Lambert with vertex colours. */
  material: THREE.Material
}

/** Visitors of one figure, two draw calls: bodies in their shirts' colours, heads in their skins'. */
export function Figures({ visitors, geometry, material }: FiguresProps) {
  const tints = useMemo(() => ({ shirts: visitors.map((v) => SHIRTS[v.shirt]), skins: visitors.map((v) => SKINS[v.skin]) }), [visitors])
  return (
    <>
      <StaticInstances placements={visitors} colors={tints.shirts} geometry={geometry.body} material={material} />
      <StaticInstances placements={visitors} colors={tints.skins} geometry={geometry.head} material={material} />
    </>
  )
}

interface FairFolkProps {
  visitors: readonly Visitor[]
  flowerBeds: readonly (Placement & { color: number })[]
}

/** The fair's toy visitors and the flowers in its beds, three draw calls: the title park's, and level 1's away from its rails (`RailFolk.tsx`) (#1192, #2861). */
export default function FairFolk({ visitors, flowerBeds }: FairFolkProps) {
  const assets = useMemo(
    () => ({
      ...buildPersonGeometry(),
      flowers: paintedBox(PLAIN, [0, 0.95, 0], [9.5, 1.9, 3.6]),
      tinted: new THREE.MeshLambertMaterial({ vertexColors: true }),
    }),
    [],
  )
  useDispose(assets)
  const flowerTints = useMemo(() => flowerBeds.map((b) => FLOWERS[b.color]), [flowerBeds])
  return (
    <>
      <Figures visitors={visitors} geometry={assets} material={assets.tinted} />
      <StaticInstances placements={flowerBeds} colors={flowerTints} geometry={assets.flowers} material={assets.tinted} />
    </>
  )
}
