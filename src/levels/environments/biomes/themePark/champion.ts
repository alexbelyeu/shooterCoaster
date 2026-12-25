import * as THREE from 'three'
import { arrived, type Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const PINK = '#ff2f9a'
const PLUM = '#7a1fd0'
const SHINE = '#ffe3f2'

const long = (at: [number, number, number], half: number, thick: number, lean = 0) =>
  painted(new THREE.SphereGeometry(1, 14, 10), PINK, at, [0, 0, lean], [thick, half, thick])

/** The balloon man's masterpiece (#2648): a balloon giraffe that lets out air with every hit, smaller and faster, and whizzes off at the last like a balloon let go. */
export const champion: Champion = {
  label: 'All Puffed Out!',
  from: 20.2,
  seconds: 4.3,
  ahead: 320,
  up: 10,
  targets: [{ x: 14, y: 0, radius: 92, hits: 10 }],
  // Side on, nose to the right.
  build: () => [
    sunShaded(
      mergePainted([
        long([-12, -22, 0], 48, 25, 1.45),
        ...[[-52, -11], [-40, 12], [22, -11], [34, 12]].map(([x, z]) => long([x, -74, z], 40, 12, x < 0 ? -0.12 : 0.12)),
        long([44, 14, 0], 36, 16, -0.3),
        long([64, 76, 0], 36, 14, -0.2),
        long([90, 116, 0], 29, 15, 1.25),
        long([58, 122, -9], 16, 6, 0.9),
        long([-66, -8, 0], 20, 6, 0.5),
        ...[[-7, 6], [7, -6]].flatMap(([z, x]) => [
          painted(new THREE.CylinderGeometry(3, 3, 22, 6), PLUM, [70 + x, 137, z]),
          paintedBall(PLUM, [70 + x, 150, z], [7, 7, 7]),
        ]),
        ...[[-34, -14, 20, 10], [-8, -26, 24, 11], [16, -12, 21, 8], [46, 26, 14, 8], [62, 62, 12, 7], [68, 90, 12, 6]].map(([x, y, z, r]) => paintedBall(PLUM, [x, y, z], [r, r, 4])),
        paintedBall('#ffffff', [86, 122, 12], [8, 9, 5]),
        paintedBall('#1b1420', [89, 122, 16], [4, 5, 3]),
        paintedBall(SHINE, [-24, -6, 19], [15, 4, 5]),
        paintedBall(PLUM, [-78, -24, 0], [8, 8, 8]),
      ]),
    ),
  ],
  pose(body, s) {
    const { age, left, jolt, end, beaten } = s
    const here = arrived(s)
    const quick = 2 + 7 * (1 - left)
    const flown = beaten ? end : 0
    // The last of the air: round in widening loops, up and away.
    const spin = 11 * flown
    body.position.set(
      (26 + 50 * (1 - left)) * Math.sin(quick * 0.45 * age) + 130 * flown * Math.sin(spin),
      12 * Math.sin(quick * 0.8 * age) + 260 * (1 - here) + 110 * flown * Math.cos(spin) + 150 * flown * flown,
      0,
    )
    body.rotation.set(0, 0, 0.1 * Math.sin(quick * age) - spin)
    const size = (0.45 + 0.55 * left) * Math.max(0.05, 1 - flown / 1.7)
    body.scale.set(size * (1 + 0.16 * jolt), size * (1 - 0.14 * jolt), size)
  },
  sound: 'squeak',
  burst: nightBurst([PINK, PLUM, SHINE], 'squeak', { shape: 'feather', size: 6 }),
}
