import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { getThemeParkLayout } from './layout'
import { QUEUE_RAIL, type ThemeParkLayout } from './parkSpec'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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

/** One queue rail section along local x: a post at its start, a hand rail and a knee rail, sunk 0.5 into the ground. */
function buildQueueRailGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    new THREE.BoxGeometry(0.5, 4, 0.5).translate(-QUEUE_RAIL / 2, 1.5, 0),
    new THREE.BoxGeometry(QUEUE_RAIL, 0.35, 0.35).translate(0, 3.3, 0),
    new THREE.BoxGeometry(QUEUE_RAIL, 0.25, 0.25).translate(0, 1.7, 0),
  ])
}

/** The promenades' and the station queue's visitors, flower beds and queue rails (#1192, #1206): five draw calls. */
function Crowd({ visitors, flowerBeds, queueRails }: Pick<ThemeParkLayout, 'visitors' | 'flowerBeds' | 'queueRails'>) {
  const assets = useMemo(
    () => ({
      ...buildPersonGeometry(),
      // The title's planter of flowers sat in a low clipped box hedge: a bed, not a painted plank, from the rider's seat.
      flowers: buildPlanterGeometry().translate(0, 0.9, 0),
      bed: new THREE.BoxGeometry(11, 1.6, 5).translate(0, 0.6, 0),
      tinted: new THREE.MeshLambertMaterial(),
      green: new THREE.MeshLambertMaterial({ color: '#2d6b2d', flatShading: true }),
      rail: buildQueueRailGeometry(),
      railPaint: new THREE.MeshLambertMaterial({ color: '#c8342c', flatShading: true }),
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
      <StaticInstances placements={queueRails} geometry={assets.rail} material={assets.railPaint} />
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
      <Crowd visitors={layout.visitors} flowerBeds={layout.flowerBeds} queueRails={layout.queueRails} />
    </>
  )
}
