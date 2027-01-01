import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const GOLD = '#ffc21a'
const RED = '#e0302a'
const DARK = '#1d2850'

/** How much nearer and smaller he is than he was drawn: as big in the frame, but in front of the kites and puffs that took a beginner's shots at him (#3332). */
const NEAR = 0.4

/** The weathercock off the lighthouse (#2655), loose on the wind: every hit spins him faster, till he screws himself up into the sky. */
export const champion: Champion = {
  label: 'Gone with the Wind!',
  from: 20.7,
  seconds: 6, // five hits for a beginner's one a second (#3332), and away before the ghost ship's second visit
  ahead: 260 * NEAR,
  tempo: 4,
  up: 10 * NEAR,
  clear: 120 * NEAR,
  targets: [{ x: 0, y: 10, radius: 80, hits: 5 }],
  build: () => [
    // In profile, the same from both sides.
    sunShaded(
      mergePainted([
        paintedBall(GOLD, [0, 0, 0], [62, 46, 26]),
        painted(new THREE.SphereGeometry(1, 12, 8), GOLD, [42, 42, 0], [0, 0, -0.4], [26, 54, 20]),
        paintedBall(GOLD, [58, 88, 0], [25, 23, 19]),
        painted(new THREE.ConeGeometry(11, 34, 6), '#ff7a1a', [94, 86, 0], [0, 0, -1.57]),
        ...[34, 54, 74].map((x) => paintedBall(RED, [x, 112, 0], [13, 18, 8])),
        paintedBall(RED, [78, 62, 0], [9, 17, 7]),
        ...[GOLD, '#19b8a6', '#fff0d0', RED].map((color, i) =>
          painted(new THREE.SphereGeometry(1, 8, 6), color, [-66 - 8 * i, 62 - 26 * i, 0], [0, 0, 0.3 + 0.38 * i], [17, 66, 8])),
        ...[-1, 1].flatMap((s) => [
          paintedBall('#ff9a1a', [-8, 4, 20 * s], [38, 24, 12]),
          paintedBall('#ffffff', [62, 92, 14 * s], [11, 12, 8]),
          paintedBall(DARK, [65, 92, 20 * s], [5, 7, 5]),
        ]),
      ]),
    ),
    // The arrow he stands on.
    sunShaded(
      mergePainted([
        painted(new THREE.CylinderGeometry(6, 6, 90, 6), DARK, [0, -75, 0]),
        painted(new THREE.BoxGeometry(200, 12, 12), DARK, [0, -92, 0]),
        painted(new THREE.ConeGeometry(24, 46, 4), RED, [115, -92, 0], [0, 0, -1.57]),
        painted(new THREE.BoxGeometry(46, 44, 6), RED, [-100, -92, 0]),
      ]),
    ),
  ],
  pose({ children, position, rotation, scale }, { phase, jolt, fall, away }) {
    children[0].rotation.y = 1.7 * phase + 14 * fall
    children[1].rotation.y = -0.6 * phase
    // Off his perch with a hop at each hit, and with the last for good.
    children[0].position.y = 14 * jolt + 620 * fall * fall
    position.set(20 * Math.sin(phase) - 480 * away, -300 * fall * fall, 0).multiplyScalar(NEAR)
    scale.setScalar(NEAR)
    rotation.z = 0.12 * Math.sin(2 * phase) + 0.2 * jolt
  },
  burst: nightBurst([GOLD, '#fff0d0'], 'shatter', { up: 40 }),
}
