import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted } from '../../shared/paintedParts'

const LIT = '#d4ff5c'
const AMBER = '#ffb52e'

/** Its right wing's plates and its body, back to front: colour, middle, half sizes and lean. */
const PLATES = [
  [LIT, 34, 18, 34, 19, 0.5],
  [LIT, 24, -16, 22, 17, -0.6],
  ['#4d7a12', 36, 19, 24, 11, 0.5],
  [AMBER, 25, -17, 13, 9, -0.6],
  [AMBER, 44, 23, 8, 7, 0],
  ['#fff6c8', 0, 0, 5, 26, 0],
] as const

/** A great moth the fireflies have made (#2520): it flutters over the rails, and a hit scatters it into lights. */
export const nightSight: NightSight = {
  label: 'Lights Everywhere!',
  seconds: 3,
  visits: [
    { from: 5.6, at: 9.8, side: 0, up: 40 },
    { from: 10.8, at: 13.8, side: 0, up: 250 },
  ],
  radius: 45,
  build: () =>
    mergePainted(
      [-1, 1].flatMap((side) =>
        PLATES.map(([color, x, y, w, h, lean], k) => painted(new THREE.CircleGeometry(1, 9), color, [side * x, y, k], [0, 0, side * lean], [w, h, 1])),
      ),
    ),
  pose(mesh, k) {
    mesh.position.set(50 * Math.sin(4 * k - 2), 14 * Math.sin(9 * k), 0)
    mesh.scale.x = 0.7 + 0.3 * Math.cos(20 * k)
  },
  call: (at) => sfx().kill(1, 'flutter', placeSound(at)),
  burst: nightBurst([LIT, AMBER], 'flutter'),
}
