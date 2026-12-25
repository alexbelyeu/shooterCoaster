import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, strut, sunShaded } from '../../shared/paintedParts'

const BALLOON = '#ffd51f'
const BAND = '#12a89a'
const COAT = '#1f3fae'
const INK = '#20183a'
const FRAME = '#ff3b30'

/** A postman on his bicycle under a balloon (#2630), pedalling over the islands ahead with the morning's letters. */
export const rareSight: NightSight = {
  label: 'Special Delivery!',
  seconds: 3.6,
  visits: [{ from: 8.5, at: 10, side: 0, up: 0 }],
  radius: 48,
  // Side on, riding to the right.
  build: () =>
    sunShaded(
      mergePainted([
        paintedBall(BALLOON, [0, 44, 0], [30, 34, 30]),
        paintedBall(BAND, [0, 44, 0], [31, 9, 31]),
        ...[-20, 20].flatMap((x) => [
          strut([x, 24, 0], [0, -14, 0], 0.8, 0.8, INK),
          painted(new THREE.TorusGeometry(12, 2, 5, 16), INK, [x, -48, 0]),
          strut([x, -48, 0], [x * 0.6, -28, 0], 2, 2, FRAME),
          strut([x, -48, 0], [x * -0.6, -34, 0], 2, 2, FRAME),
        ]),
        strut([-4, -30, 0], [4, -12, 0], 7, 6, COAT),
        strut([-4, -30, 0], [4, -48, 3], 4, 3, COAT),
        strut([4, -16, 5], [15, -26, 3], 2.5, 2, COAT),
        paintedBall('#ffc9a0', [7, -4, 0], [6, 7, 6]),
        painted(new THREE.CylinderGeometry(6, 7, 5, 8), COAT, [6, 3, 0]),
        painted(new THREE.BoxGeometry(18, 13, 12), '#ffffff', [-20, -28, 0]),
      ]),
    ),
  pose(mesh, k) {
    mesh.position.set(150 * k - 95, 165 * k + 85, -90 - 370 * k)
    mesh.rotation.set(0, 0.3, 0.12 * Math.sin(16 * k))
  },
  call: (at) => sfx().kill(1, 'squeak', placeSound(at)),
  burst: nightBurst(['#ffffff', BALLOON, BAND], 'pop', { shape: 'confetti', size: 8, swirl: 1.5 }),
}
