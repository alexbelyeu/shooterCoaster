import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, strut, sunShaded } from '../../shared/paintedParts'

const HIDE = '#8a2f9e'
const DARK = '#240a34'
const LAMP = '#fff27a'

/** An anglerfish up from the deep (#2655): only his lamp is soft, and it burns lower with every hit, till he is left in the dark. */
export const champion: Champion = {
  label: 'Lights Out!',
  from: 18.4,
  seconds: 4, // gone before the Rogue Wave stands over the rails
  ahead: 260,
  tempo: 2,
  up: 0,
  targets: [{ x: 0, y: 112, radius: 48, hits: 7 }],
  glow: 1,
  build: () => [
    sunShaded(
      mergePainted([
        paintedBall(HIDE, [0, -16, -30], [104, 88, 60]),
        paintedBall(DARK, [0, -40, 12], [80, 44, 26]),
        // Fangs down from the top lip and up from the bottom one, between each other.
        ...[-3, -2, -1, 0, 1, 2, 3].flatMap((i) =>
          [0, Math.PI].map((down) => painted(new THREE.ConeGeometry(9, 38, 5), '#ffffff', [22 * i - 2 * down, down ? -14 - i * i : -70 + 2 * i * i, 34 - 2 * i * i], [down, 0, 0.1 * i]))),
        ...eyes(DARK, 44, 30, 20),
        strut([0, 60, -30], [0, 156, -10], 7, 5, HIDE),
        strut([0, 156, -10], [0, 112, 10], 5, 4, HIDE),
      ]),
    ),
    mergePainted([
      paintedBall('#ffffff', [0, 0, 4], [22, 24, 12]),
      ...[0, 0.785].map((turn) => painted(new THREE.CircleGeometry(92, 4), LAMP, [0, 0, 0], [0, 0, turn])),
    ]),
    sunShaded(mergePainted([-1, 1].map((s) => painted(new THREE.ConeGeometry(44, 90, 3), '#ff5fa2', [118 * s, -20, -30], [0, 0, 1.57 * s], [1, 1, 0.2])))),
  ],
  pose({ children, position, rotation }, { phase, left, jolt, fall, away }) {
    const [, lamp, fins] = children
    const sway = Math.sin(1.3 * phase)
    lamp.position.set(0, 112, 16)
    lamp.rotation.z = phase
    lamp.scale.setScalar(0.3 + 0.7 * left + 0.3 * jolt)
    lamp.visible = left > 0.01
    fins.rotation.x = 0.5 * Math.sin(7 * phase)
    // In from the dark ahead and back into it; with his lamp out he rolls over and sinks.
    position.set(22 * sway, 10 * Math.sin(2 * phase) - 50 - 500 * Math.max(0, fall - 0.4) ** 2, -900 * away - 30 * jolt)
    rotation.z = 0.1 * sway + Math.PI * Math.min(1, 2 * fall)
  },
  burst: nightBurst([LAMP, '#ffffff'], 'hiss'),
}
