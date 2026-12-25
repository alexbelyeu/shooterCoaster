import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted, sunShaded } from '../../shared/paintedParts'

const YELLOW = '#ffd21c'
const ORANGE = '#ff6a14'

const ball = (color: string, at: [number, number, number], size: [number, number, number]) =>
  painted(new THREE.SphereGeometry(1, 16, 10), color, at, undefined, size)

/** A rubber duck as big as a house, off the hook-a-duck stall (#2624): it paddles over the park on waves nobody else can see. */
export const rareSight: NightSight = {
  label: 'Hooked a Duck!',
  seconds: 4.4,
  visits: [{ from: 34, at: 36, side: 0, up: 120 }],
  radius: 52,
  // Side on, beak to the right.
  build: () =>
    sunShaded(
      mergePainted([
        ball(YELLOW, [0, 0, 0], [46, 28, 30]),
        painted(new THREE.ConeGeometry(16, 34, 8), YELLOW, [-42, 18, 0], [0, 0, 0.7]),
        ball(YELLOW, [26, 40, 0], [23, 23, 21]),
        ball(ORANGE, [50, 36, 0], [16, 6, 13]),
        ball('#ffb000', [-8, 5, 25], [24, 13, 9]),
        ball('#ffffff', [34, 46, 17], [7, 8, 5]),
        ball('#1b1420', [36, 46, 21], [4, 5, 3]),
      ]),
    ),
  pose(mesh, k) {
    mesh.position.set(150 * k - 75, 16 * Math.sin(20 * k), -100 - 350 * k)
    mesh.rotation.set(0, -0.35, 0.28 * Math.cos(20 * k))
  },
  call: (at) => sfx().kill(1, 'squeak', placeSound(at)),
  burst: nightBurst([YELLOW, '#fff3b0', ORANGE], 'squeak', { shape: 'feather', size: 7 }),
}
