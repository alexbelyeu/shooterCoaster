import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { getThemeParkLayout } from './layout'
import type { ThemeParkLayout } from './parkSpec'
import Midway from './Midway'
import TentsAndFlags from './TentsAndFlags'
import { themeParkShadowCasters } from './shadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { FLOWERS, SHIRTS, SKINS, buildPersonGeometry, buildPlanterGeometry } from './crowd'

function Hedges({ hedges }: { hedges: ThemeParkLayout['hedges'] }) {
  const assets = useMemo(
    () => ({
      // Sunk 4 below y = 0 so it doesn't float on slopes.
      hedge: new THREE.BoxGeometry(18, 14, 6).translate(0, 3, 0),
      green: new THREE.MeshPhongMaterial({ color: '#2d6b2d', flatShading: true }),
    }),
    [],
  )
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])
  return <StaticInstances placements={hedges} geometry={assets.hedge} material={assets.green} />
}

/** The promenades' visitors and flower beds (#1192): the title's toy crowd, four draw calls. */
function Crowd({ visitors, flowerBeds }: Pick<ThemeParkLayout, 'visitors' | 'flowerBeds'>) {
  const assets = useMemo(
    () => ({
      ...buildPersonGeometry(),
      // The title's planter of flowers sat in a low clipped box hedge: a bed, not a painted plank, from the rider's seat.
      flowers: buildPlanterGeometry().translate(0, 0.9, 0),
      bed: new THREE.BoxGeometry(11, 1.6, 5).translate(0, 0.6, 0),
      tinted: new THREE.MeshLambertMaterial(),
      green: new THREE.MeshLambertMaterial({ color: '#2d6b2d', flatShading: true }),
    }),
    [],
  )
  useEffect(() => () => Object.values(assets).forEach((a) => a.dispose()), [assets])
  const shirts = useMemo(() => visitors.map((v) => SHIRTS[v.shirt]), [visitors])
  const skins = useMemo(() => visitors.map((v) => SKINS[v.skin]), [visitors])
  const flowers = useMemo(() => flowerBeds.map((b) => FLOWERS[b.color]), [flowerBeds])
  return (
    <>
      <StaticInstances placements={visitors} colors={shirts} geometry={assets.body} material={assets.tinted} />
      <StaticInstances placements={visitors} colors={skins} geometry={assets.head} material={assets.tinted} />
      <StaticInstances placements={flowerBeds} geometry={assets.bed} material={assets.green} />
      <StaticInstances placements={flowerBeds} colors={flowers} geometry={assets.flowers} material={assets.tinted} />
    </>
  )
}

export default function FunfairDecorations({ heightFn, groundFn, track, atmosphere }: BiomeDecorationsProps) {
  const layout = useMemo(() => getThemeParkLayout(track, heightFn, groundFn), [track, heightFn, groundFn])
  useContactShadows(useMemo(() => themeParkShadowCasters(layout), [layout]))
  return (
    <>
      <Midway layout={layout} lampGlow={atmosphere.lampGlow} />
      <TentsAndFlags layout={layout} />
      <Hedges hedges={layout.hedges} />
      <Crowd visitors={layout.visitors} flowerBeds={layout.flowerBeds} />
    </>
  )
}
