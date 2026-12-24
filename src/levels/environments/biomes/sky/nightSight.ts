import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted, paintedPolygon } from '../../shared/paintedParts'

/** A mast at `x`, `tall`, with its two torn sails. */
const mast = (x: number, tall: number) => [
  painted(new THREE.CylinderGeometry(1, 1, tall, 4), '#2f8f88', [x, tall / 2, 0]),
  ...[0.2, 0.62].map((y) => {
    const [low, high, w] = [y * tall, (y + 0.34) * tall, 20 - 9 * y]
    return paintedPolygon([x - w, low + 6, 4, x + w * 0.3, low - 3, 4, x + w * 0.8, high, 2, x - w, low + 6, 4, x + w * 0.8, high, 2, x - w * 0.8, high, 2], '#b6fff0')
  }),
]

/** A ghost ship under sail across the cloud sea (#2520): a hit sends it up in lights. */
export const nightSight: NightSight = {
  label: 'Ghost Ship!',
  seconds: 3.2,
  visits: [
    { from: 9.8, at: 13.6, side: 0, up: 100 },
    { from: 22.2, at: 25.7, side: 0, up: 60 },
  ],
  radius: 75,
  build: () =>
    mergePainted([
      paintedPolygon([-62, 16, 0, -44, -16, 0, 40, -16, 0, -62, 16, 0, 40, -16, 0, 60, 6, 0, -62, 16, 0, 60, 6, 0, -30, 2, 0, 60, 6, 0, 96, 26, 0, 56, -2, 0], '#4fd6c4'),
      ...mast(-32, 62),
      ...mast(4, 84),
      ...mast(36, 60),
      ...[-46, -20, 6, 32].map((x) => painted(new THREE.OctahedronGeometry(4), '#ffe08a', [x, -4, 2])),
    ]),
  pose(mesh, k) {
    mesh.scale.setScalar(1.4)
    mesh.position.set(160 * k - 90, 6 * Math.sin(8 * k), 0)
    mesh.rotation.z = 0.08 * Math.sin(8 * k + 1)
  },
  call: (at) => sfx().kill(1, 'flutter', placeSound(at)),
  burst: nightBurst(['#b6fff0', '#4fd6c4', '#ffe08a'], 'shatter', { gravity: -26 }),
}
