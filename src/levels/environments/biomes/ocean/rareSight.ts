import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const GLASS = '#ff9d2e'
const PAPER = '#fff6dc'
const WAX = '#ff3355'

/** A message in a bottle as big as a boat (#2630), bobbing across the swell the Rogue Wave leaves. */
export const rareSight: NightSight = {
  label: 'Message Received!',
  seconds: 3.1,
  visits: [{ from: 24.3, at: 26, side: 0, up: -46 }],
  radius: 40,
  // On its side, cork to the right, the letter showing through the glass.
  build: () =>
    sunShaded(
      mergePainted([
        painted(new THREE.CylinderGeometry(20, 20, 60, 12), GLASS, [-14, 0, 0], [0, 0, 1.57]),
        paintedBall(GLASS, [16, 0, 0], [18, 20, 20]),
        painted(new THREE.CylinderGeometry(7, 8, 34, 10), GLASS, [42, 0, 0], [0, 0, 1.57]),
        painted(new THREE.CylinderGeometry(9, 9, 5, 10), GLASS, [56, 0, 0], [0, 0, 1.57]),
        painted(new THREE.CylinderGeometry(7, 6, 14, 10), '#9a4f1f', [64, 0, 0], [0, 0, 1.57]),
        painted(new THREE.BoxGeometry(48, 24, 38), PAPER, [-12, 3, 3]),
        paintedBall(WAX, [-12, 3, 22], [7, 7, 3]),
      ]),
    ),
  pose(mesh, k) {
    mesh.position.set(60 - 70 * k, 6 * Math.sin(14 * k), -130 - 260 * k)
    mesh.rotation.set(0.3 * Math.sin(9 * k), 0.25, 0.35 + 0.22 * Math.cos(14 * k))
  },
  call: (at) => sfx().kill(1, 'splash', placeSound(at)),
  burst: nightBurst([PAPER, GLASS, WAX], 'shatter', { shape: 'confetti', size: 7, up: 40 }),
}
