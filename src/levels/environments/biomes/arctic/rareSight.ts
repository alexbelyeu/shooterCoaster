import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted, sunShaded } from '../../shared/paintedParts'

const RED = '#ff3326'
const FLAME = '#ffb01f'
const COAT = '#1a1c33'

const ball = (color: string, at: [number, number, number], size: [number, number, number]) =>
  painted(new THREE.SphereGeometry(1, 12, 8), color, at, undefined, size)

/** A penguin on a rocket sledge (#2624) loops the loop against the northern lights. */
export const rareSight: NightSight = {
  label: 'Rocket Penguin!',
  seconds: 4.2,
  visits: [{ from: 17, at: 20, side: 0, up: -12 }],
  radius: 42,
  // Side on, riding to the right.
  build: () =>
    sunShaded(
      mergePainted([
        painted(new THREE.BoxGeometry(70, 6, 24), RED, [0, -20, 0]),
        painted(new THREE.BoxGeometry(24, 6, 24), RED, [42, -12, 0], [0, 0, 0.8]),
        painted(new THREE.CylinderGeometry(8, 8, 34, 8), '#ffffff', [-34, -9, 0], [0, 0, 1.57]),
        painted(new THREE.ConeGeometry(9, 46, 8), FLAME, [-73, -9, 0], [0, 0, 1.57]),
        ball(COAT, [2, 4, 0], [16, 22, 15]),
        ball('#ffffff', [8, 2, 0], [13, 17, 12]),
        ball(COAT, [6, 32, 0], [13, 13, 12]),
        painted(new THREE.ConeGeometry(5, 16, 6), FLAME, [24, 31, 0], [0, 0, -1.57]),
        ball('#ffffff', [11, 35, 9], [4, 5, 4]),
        painted(new THREE.TorusGeometry(12, 4, 6, 12), RED, [5, 20, 0], [1.57, 0, 0]),
      ]),
    ),
  pose(mesh, k) {
    const turn = 9 * k - 1.2
    mesh.position.set(42 * Math.sin(turn) + 200 * k - 115, 105 * k - 42 * Math.cos(turn) + 25, 90 - 430 * k)
    mesh.rotation.z = turn
  },
  call: (at) => sfx().kill(1, 'hiss', placeSound(at)),
  burst: nightBurst([RED, FLAME, '#ffffff'], 'pop', { shape: 'spark', up: 40, gravity: 30 }),
}
