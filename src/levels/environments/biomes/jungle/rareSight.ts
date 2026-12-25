import * as THREE from 'three'
import { placeSound, sfx } from '@/audio/sfx'
import { nightBurst, type NightSight } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const GOLD = '#ffc21a'
const JADE = '#18e08a'
const DARK = '#5a2c00'
const R = 20

/** A golden idol's head (#2630), loose from its shrine: it rolls down the temple's dark passage ahead of the car. */
export const rareSight: NightSight = {
  label: 'Finders Keepers!',
  seconds: 3.6,
  visits: [{ from: 22.3, at: 24, side: 0, up: R - 12 }], // on the floor, 12 under the rails (`TEMPLE_PASSAGE.rail`)
  radius: 24,
  // A face either side, so one is always coming round.
  build: () =>
    sunShaded(
      mergePainted([
        paintedBall(GOLD, [0, 0, 0], [R, R, R]),
        ...[-1, 1].flatMap((side) => [
          painted(new THREE.CylinderGeometry(9, 9, 6, 8), JADE, [side * 21, 0, 0], [0, 0, 1.57]),
          paintedBall(JADE, [7, 6, side * 17], [5, 4, 4]),
          paintedBall(JADE, [-7, 6, side * 17], [5, 4, 4]),
          paintedBall(GOLD, [0, 0, side * 20], [3, 6, 4]),
          painted(new THREE.BoxGeometry(16, 5, 4), DARK, [0, -9, side * 17]),
        ]),
      ]),
    ),
  pose(mesh, k) {
    mesh.position.set(16 * Math.sin(8 * k), 10 * Math.abs(Math.sin(11 * k)), 200 - 590 * k)
    mesh.rotation.x = -590 * k / R
  },
  call: (at) => sfx().kill(1, 'crunch', placeSound(at)),
  burst: nightBurst([GOLD, '#fff0a0', JADE], 'shatter', { shape: 'chunk', size: 5, up: 50, gravity: 90, spin: 8 }),
}
