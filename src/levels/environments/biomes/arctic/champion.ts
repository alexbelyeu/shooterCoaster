import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const HIDE = '#b4553c'
const CREAM = '#ffe2c4'
const DARK = '#301418'
const ICE = '#9fe8ff'

/** The floe's blocks, left (below 0) to right, in the order his hits snap them off: the outermost first, the last under him. */
const BLOCKS = [-3, 3, -2, 2, -1, 1, 0]

/** A walrus too fat for his floe (#2655): every hit snaps a block off its end, till he sits on nothing. */
export const champion: Champion = {
  label: 'Thin Ice!',
  from: 18,
  seconds: 4, // gone before the mammoth's block comes up the ridge
  ahead: 260,
  tempo: 1.6,
  up: 10,
  targets: [{ x: 0, y: 10, radius: 80, hits: BLOCKS.length }],
  build: () => [
    sunShaded(
      mergePainted([
        paintedBall(HIDE, [0, -8, 0], [74, 66, 46]),
        paintedBall(CREAM, [0, -22, 16], [50, 46, 36]),
        paintedBall(HIDE, [0, 58, 14], [46, 40, 36]),
        paintedBall(DARK, [0, 60, 52], [10, 7, 6]),
        painted(new THREE.ConeGeometry(26, 44, 10), '#ff3326', [0, 112, 10]),
        paintedBall('#ffffff', [0, 136, 10], [11, 11, 11]),
        ...eyes(DARK, 20, 74, 42),
        ...[-1, 1].flatMap((s) => [
          paintedBall(CREAM, [16 * s, 44, 46], [19, 14, 12]),
          painted(new THREE.ConeGeometry(8, 62, 6), '#ffffff', [17 * s, 8, 50], [Math.PI, 0, 0]),
        ]),
      ]),
    ),
    ...[-1, 1].map((s) => sunShaded(paintedBall(HIDE, [96 * s, 0, 8], [42, 15, 12]))),
    ...BLOCKS.map((x) =>
      sunShaded(
        mergePainted([
          painted(new THREE.BoxGeometry(42, 22, 90), '#ffffff', [44 * x, -80, 0]),
          painted(new THREE.ConeGeometry(24, 50, 5), ICE, [44 * x, -115, 0], [Math.PI, x, 0]),
        ]),
      ),
    ),
  ],
  pose({ children, position, rotation }, { phase, left, jolt, fall, away }) {
    // The less floe he has, the harder he paddles and rocks.
    const panic = 1.2 - left
    children[2].rotation.z = 0.4 * panic * Math.sin(11 * phase)
    children[1].rotation.z = -children[2].rotation.z
    // Block `i` goes as hit `i` + 1 jolts him, out of sight as the jolt ends.
    BLOCKS.forEach((_, i) => (children[3 + i].position.y = -900 * Math.max(0, BLOCKS.length * (1 - left) - jolt - i)))
    // Beaten, he hangs there long enough to look down.
    position.set(16 * Math.sin(1.3 * phase), 10 * Math.sin(2.2 * phase) - 340 * away - 700 * Math.max(0, fall - 0.4) ** 2, 0)
    rotation.z = 0.25 * panic * Math.sin(2.6 * phase)
  },
  burst: nightBurst(['#ffffff', ICE], 'shatter', { gravity: 60, size: 6 }),
}
