import { useMemo } from 'react'
import * as THREE from 'three'
import { useDispose } from '../../shared/useDispose'
import { Figures } from './FairFolk'
import type { Visitor } from './parkSpec'
import { buildRailFolk } from './railFolk'

/** The visitors at level 1's rails (#2998), two draw calls a figure. */
export default function RailFolk({ visitors }: { visitors: readonly Visitor[] }) {
  const assets = useMemo(() => ({ figures: buildRailFolk(), paint: new THREE.MeshLambertMaterial({ vertexColors: true }) }), [])
  useDispose(assets)
  const byFigure = useMemo(() => assets.figures.map((_, k) => visitors.filter((v) => v.figure === k)), [assets, visitors])
  return assets.figures.map((geometry, k) => <Figures key={k} visitors={byFigure[k]} geometry={geometry} material={assets.paint} />)
}
