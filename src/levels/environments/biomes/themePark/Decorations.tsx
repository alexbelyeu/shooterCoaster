import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { getThemeParkLayout } from './layout'
import { QUEUE_RAIL } from './parkSpec'
import Midway from './Midway'
import { standingMidway } from './runawayWheel'
import TentsAndFlags from './TentsAndFlags'
import { themeParkShadowCasters } from './shadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { FLOWERS } from './crowd'
import FairFolk from './FairFolk'
import { type Block, blockGeometry, mergePainted, painted } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'

const RED = '#c8352e'
const WOOD = '#b5652e'
const IRON = '#2b3a33'
const CREAM = '#fff2c0'

const built = (blocks: Block[], ...more: THREE.BufferGeometry[]) => mergePainted([...blocks.map((b) => blockGeometry(b)), ...more])

/** The park's small furniture by its list in the layout, each one draw call on the same paint. */
const buildFurniture = () => ({
  // A queue rail section along local x: a post at its start, a hand rail and a knee rail, sunk 0.5 into the ground.
  queueRails: built([
    [0.5, 4, 0.5, RED, -QUEUE_RAIL / 2, 1.5, 0],
    [QUEUE_RAIL, 0.35, 0.35, RED, 0, 3.3, 0],
    [QUEUE_RAIL, 0.25, 0.25, RED, 0, 1.7, 0],
  ]),
  // A promenade bench facing local -z, a visitor's knee high, with a lamp post at its +x end (#1278).
  benches: built([
    [9, 0.4, 2.6, WOOD, 0, 2.6, 0],
    [9, 1.8, 0.35, WOOD, 0, 4, 1.2],
    [0.4, 2.6, 2.4, IRON, -3.8, 1.3, 0],
    [0.4, 2.6, 2.4, IRON, 3.8, 1.3, 0],
    [0.45, 15, 0.45, IRON, 6, 7.5, 0, 0, 6, 0.7],
    [1.3, 2.2, 1.3, CREAM, 6, 16, 0, 0, 6, 0.7],
  ]),
  // Clumps of flowers in rows, in a low clipped hedge: planted ground, never rings a rider could take for a target (#2861).
  gardens: built(
    [[34, 6, 20, '#4a8a2a', 0, -1, 0]],
    ...Array.from({ length: 18 }, (_, i) =>
      painted(new THREE.ConeGeometry(2.7, 3, 5, 1, true), FLOWERS[i % 3], [i * 1.7 - 14.5, 3, (i % 3) * 6 - 6])),
  ),
  // A gingham blanket under a striped parasol (#2861).
  picnics: built(
    [[0.4, 13, 0.4, IRON, 0, 7, 0]],
    painted(new THREE.PlaneGeometry(24, 16, 6, 4).rotateX(-Math.PI / 2), (x, _y, z) => (((x >> 2) + (z >> 2)) % 2 ? RED : CREAM), [0, 1.2, 0]),
    painted(new THREE.ConeGeometry(9, 4, 12, 1, true), (x, _y, z) => (Math.floor((Math.atan2(z, x) / Math.PI) * 6) % 2 ? '#3a8fd0' : CREAM), [0, 14, 0]),
  ),
})

/** The midway, the tents, the promenades' and the station queue's furniture and visitors (#1192, #1206, #1278), and the hillsides' gardens and picnics (#2861). */
export default function FunfairDecorations({ heightFn, groundFn, track, atmosphere }: BiomeDecorationsProps) {
  const layout = useMemo(() => getThemeParkLayout(track, heightFn, groundFn), [track, heightFn, groundFn])
  const midway = useMemo(() => standingMidway(layout), [layout])
  useContactShadows(useMemo(() => themeParkShadowCasters(midway), [midway]))
  const assets = useMemo(() => ({ ...buildFurniture(), paint: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }) }), [])
  useDispose(assets)
  return (
    <>
      <Midway layout={midway} lampGlow={atmosphere.lampGlow} />
      <TentsAndFlags layout={layout} />
      <FairFolk visitors={layout.visitors} flowerBeds={layout.flowerBeds} hedged />
      <StaticInstances placements={layout.queueRails} geometry={assets.queueRails} material={assets.paint} />
      <StaticInstances placements={layout.benches} geometry={assets.benches} material={assets.paint} />
      <StaticInstances matrices={layout.gardens} geometry={assets.gardens} material={assets.paint} />
      <StaticInstances matrices={layout.picnics} geometry={assets.picnics} material={assets.paint} />
    </>
  )
}
