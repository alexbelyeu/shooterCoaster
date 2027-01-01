import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const PINK = '#ff2f9a'
const PLUM = '#7a1fd0'
const SHINE = '#ffffff'

/** Its distance, size and moves against the other champions' 250 units: nearer than the balloons that took a beginner's shots at it (#3270). */
const NEAR = 0.4
/** Drawn a little under its modelled size to leave room to see round it. */
const SIZE = 0.8 * NEAR

const long = (at: [number, number, number], half: number, thick: number, lean = 0) =>
  painted(new THREE.SphereGeometry(1, 14, 10), PINK, at, [0, 0, lean], [thick, half, thick])

/** The balloon man's masterpiece (#2648): a balloon giraffe that lets out air with every hit, smaller and faster, and whizzes off at the last like a balloon let go. */
export const champion: Champion = {
  label: 'All Puffed Out!',
  from: 21.9,
  // Five hits by 27.3 s, when the car goes into the loop: a beginner's one a second beats it (#3270).
  seconds: 5.4,
  ahead: 250 * NEAR,
  tempo: 3.5,
  up: 10 * NEAR,
  clear: 120 * NEAR,
  targets: [{ x: 14, y: 0, radius: 92, hits: 5 }],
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
        paintedBall(PLUM, [-78, -24, 0], [8, 8, 8]),
        ...[[-34, -14, 20, 10], [-8, -26, 24, 11], [16, -12, 21, 8], [46, 26, 14, 8], [62, 62, 12, 7], [68, 90, 12, 6]].map(([x, y, z, r]) => paintedBall(PLUM, [x, y, z], [r, r, 4])),
        paintedBall(SHINE, [86, 122, 12], [8, 9, 5]),
        paintedBall('#1b1420', [89, 122, 16], [4, 5, 3]),
        paintedBall(SHINE, [-24, -6, 19], [15, 4, 5]),
      ]),
    ),
  ],
  pose(body, { phase, left, jolt, fall, away }) {
    // The last of the air: round in widening loops, up and away.
    const spin = 11 * fall
    body.position.set(
      (20 + 40 * (1 - left)) * Math.sin(0.9 * phase) + 130 * fall * Math.sin(spin),
      12 * Math.sin(1.6 * phase) + 260 * away + 110 * fall * Math.cos(spin) + 150 * fall * fall,
      0,
    )
    body.position.multiplyScalar(NEAR)
    body.rotation.set(0, 0, 0.1 * Math.sin(2 * phase) - spin)
    const size = SIZE * (0.45 + 0.55 * left) * Math.max(0.05, 1 - fall / 1.7)
    body.scale.set(size * (1 + 0.16 * jolt), size * (1 - 0.14 * jolt), size)
  },
  burst: nightBurst([PINK, PLUM, SHINE], 'squeak', { shape: 'feather', size: 6 }),
}
