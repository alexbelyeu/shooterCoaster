import { useMemo } from 'react'
import * as THREE from 'three'
import StaticInstances from '../../shared/StaticInstances'
import { useDispose } from '../../shared/useDispose'
import { FLOWERS, HEDGE_GREEN, SHIRTS, SKINS, buildPersonGeometry } from './crowd'
import type { Placement, Visitor } from './parkSpec'

interface FairFolkProps {
  visitors: readonly Visitor[]
  flowerBeds: readonly (Placement & { color: number })[]
  /** Each bed in a low clipped box hedge, so it reads as a bed from the rider's seat, not a painted plank. */
  hedged?: boolean
}

/** The fair's toy visitors and the flowers in its beds, three draw calls or, `hedged`, four: the title park's and level 1's (#1192, #2861). */
export default function FairFolk({ visitors, flowerBeds, hedged }: FairFolkProps) {
  const assets = useMemo(
    () => ({
      ...buildPersonGeometry(),
      flowers: new THREE.BoxGeometry(9.5, 1, 3.6).translate(0, hedged ? 1.4 : 0.5, 0),
      tinted: new THREE.MeshLambertMaterial(),
      hedge: new THREE.BoxGeometry(11, 1.6, 5).translate(0, 0.6, 0),
      green: new THREE.MeshLambertMaterial({ color: HEDGE_GREEN, flatShading: true }),
    }),
    [hedged],
  )
  useDispose(assets)
  const shirts = useMemo(() => visitors.map((v) => SHIRTS[v.shirt]), [visitors])
  const skins = useMemo(() => visitors.map((v) => SKINS[v.skin]), [visitors])
  const flowers = useMemo(() => flowerBeds.map((b) => FLOWERS[b.color]), [flowerBeds])
  return (
    <>
      <StaticInstances placements={visitors} colors={shirts} geometry={assets.body} material={assets.tinted} />
      <StaticInstances placements={visitors} colors={skins} geometry={assets.head} material={assets.tinted} />
      <StaticInstances placements={flowerBeds} colors={flowers} geometry={assets.flowers} material={assets.tinted} />
      {hedged && <StaticInstances placements={flowerBeds} geometry={assets.hedge} material={assets.green} />}
    </>
  )
}
