import { useMemo } from 'react'
import * as THREE from 'three'
import type { BiomeDecorationsProps } from '../../shared/types'
import { LAKE } from './fairground'
import { getThemeParkLayout } from './layout'
import { QUEUE_RAIL } from './parkSpec'
import Midway, { buildPathGeometry } from './Midway'
import { standingMidway } from './runawayWheel'
import TentsAndFlags from './TentsAndFlags'
import { themeParkShadowCasters } from './shadows'
import { useContactShadows } from '../../shared/ContactShadows'
import StaticInstances from '../../shared/StaticInstances'
import { FLOWERS } from './crowd'
import FairFolk from './FairFolk'
import RailFolk from './RailFolk'
import { type Block, blockGeometry, mergePainted, painted } from '../../shared/paintedParts'
import { useDispose } from '../../shared/useDispose'

const HEDGE = '#4a8a2a'
const RED = '#c8352e'
const WOOD = '#b5652e'
const IRON = '#2b3a33'
const CREAM = '#fff2c0'
/** The lake: the day's sky, or the night's, lying in it. */
const WATER = '#7fd4fb'
const NIGHT_WATER = '#16324f'

const built = (blocks: Block[], ...more: THREE.BufferGeometry[]) => mergePainted([...blocks.map((b) => blockGeometry(b)), ...more])

/** The park's small furniture by its list in the layout, each one draw call on the same paint. */
const buildFurniture = () => ({
  // A low clipped box hedge round `FairFolk`'s flowers: a bed, not a painted plank, from the rider's seat.
  flowerBeds: built([[11, 1.6, 5, HEDGE, 0, 0.6, 0]]),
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
    [0.7, 15, 0.7, IRON, 6, 7.5, 0],
    [2, 2.4, 2, CREAM, 6, 16, 0],
  ]),
  // Clumps of flowers in rows, in a low clipped hedge: planted ground, never rings a rider could take for a target (#2861).
  gardens: built(
    [[34, 6, 20, HEDGE, 0, 0, 0]],
    ...Array.from({ length: 18 }, (_, i) =>
      painted(new THREE.ConeGeometry(2.7, 3, 5, 1, true), FLOWERS[i % 3], [i * 1.7 - 14.5, 4, (i % 3) * 6 - 6])),
  ),
  // A gingham blanket under a striped parasol (#2861).
  picnics: built(
    [[0.7, 15, 0.7, IRON, 0, 7.5, 0]],
    painted(new THREE.PlaneGeometry(24, 16, 6, 4).rotateX(-Math.PI / 2), (x, _y, z) => (((x >> 2) + (z >> 2)) % 2 ? RED : CREAM), [0, 1.2, 0]),
    painted(new THREE.ConeGeometry(9, 4, 12, 1, true), (x, _y, z) => (Math.floor(Math.atan2(z, x) * 1.91) % 2 ? '#3a8fd0' : CREAM), [0, 14, 0]),
  ),
  // The bandstand, square so its roof is no ring from the air (#2861).
  bandstand: built([
    [40, 4, 40, CREAM, 0, 2, 0],
    ...[-1, 1].flatMap((x) => [-1, 1].map((z): Block => [1.5, 20, 1.5, IRON, x * 17, 14, z * 17])),
    [32, 14, 32, RED, 0, 31, 0, 0, 4, 0, [0, Math.PI / 4, 0]],
  ]),
})

/** The midway, the tents, the promenades' and the station queue's furniture and visitors (#1192, #1206, #1278), and the hillsides' gardens and picnics (#2861). */
export default function FunfairDecorations({ heightFn, groundFn, track, atmosphere }: BiomeDecorationsProps) {
  const layout = useMemo(() => getThemeParkLayout(track, heightFn, groundFn), [track, heightFn, groundFn])
  const midway = useMemo(() => standingMidway(layout), [layout])
  const folk = useMemo(() => ({
    atRails: layout.visitors.filter((v) => v.figure !== undefined),
    away: layout.visitors.filter((v) => v.figure === undefined),
  }), [layout])
  useContactShadows(useMemo(() => themeParkShadowCasters(midway), [midway]))
  const assets = useMemo(() => ({ ...buildFurniture(), lake: buildPathGeometry([LAKE]), water: new THREE.MeshBasicMaterial({ color: atmosphere.lampGlow ? NIGHT_WATER : WATER }), paint: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }) }), [atmosphere])
  useDispose(assets)
  const station = useMemo(() => (atmosphere.lampGlow ? { x: track.x[0], z: track.z[0] } : undefined), [track, atmosphere])
  return (
    <>
      <Midway layout={midway} lampGlow={atmosphere.lampGlow} litFrom={station} />
      <TentsAndFlags layout={layout} />
      <FairFolk visitors={folk.away} flowerBeds={layout.flowerBeds} />
      <RailFolk visitors={folk.atRails} />
      {(['flowerBeds', 'queueRails', 'benches'] as const).map((kind) => (
        <StaticInstances key={kind} placements={layout[kind]} geometry={assets[kind]} material={assets.paint} />
      ))}
      {(['gardens', 'picnics'] as const).map((kind) => (
        <StaticInstances key={kind} matrices={layout[kind]} geometry={assets[kind]} material={assets.paint} />
      ))}
      <mesh geometry={assets.bandstand} material={assets.paint} position={[-390, 0, 380]} />
      {/* Over the shore, which is a path's strip. */}
      <mesh geometry={assets.lake} material={assets.water} renderOrder={2} />
    </>
  )
}
