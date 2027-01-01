import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { lightDisc } from '../../shared/lightDisc'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, strut, sunShaded } from '../../shared/paintedParts'

const HIVIS = '#ffd21a'
const DARK = '#15123a'
const LIGHT = '#ff3fc4'

/**
 * A street sweeper that eats every shot (#2655): his glass belly fills with their light, till he has had one too many.
 * He sweeps close in front of the car: a rider shoots what is nearest, and at 205 ahead the drones flying past between them took a beginner's shots (#3277).
 */
export const champion: Champion = {
  label: 'One Too Many!',
  from: 29.8,
  seconds: 5.6, // five hits for a beginner's one a second (#3332)
  ahead: 110,
  tempo: 3,
  up: 0,
  clear: 80,
  targets: [{ x: 0, y: -8, radius: 76, hits: 5 }],
  glow: 1,
  build: () => {
    const brush = mergePainted([
      ...Array.from({ length: 10 }, (_, i) => painted(new THREE.CircleGeometry(52, 3, -0.26, 0.52), i % 2 ? '#ffffff' : '#ff7a1a', [0, 0, 0], [0, 0, 0.628 * i])),
      paintedBall(DARK, [0, 0, 2], [18, 18, 8]),
    ])
    return [
      sunShaded(
        mergePainted([
          paintedBall(HIVIS, [0, -4, -30], [88, 84, 50]),
          paintedBall(DARK, [0, -12, 6], [66, 62, 20]),
          // The cab: a flat cap, a beacon, and a mouth open over the belly.
          painted(new THREE.BoxGeometry(110, 66, 50), HIVIS, [0, 88, -14]),
          painted(new THREE.BoxGeometry(136, 12, 66), DARK, [0, 126, -8]),
          paintedBall('#ff7a1a', [0, 138, -8], [18, 20, 18]),
          paintedBall(DARK, [0, 66, 12], [40, 14, 8]),
          ...eyes(DARK, 28, 100, 14),
          ...[-1, 1].map((s) => strut([70 * s, -30, -20], [112 * s, -40, -6], 14, 9, DARK)),
        ]),
      ),
      lightDisc(LIGHT, '#a01cff', 56, 84, 7),
      brush,
      brush.clone(),
    ]
  },
  pose({ children, position, rotation, scale }, { phase, left, jolt, fall, away }) {
    const [cab, light, ...brushes] = children
    light.position.set(0, -12, 39)
    light.rotation.z = phase
    light.scale.setScalar(1.15 - left + 0.15 * jolt + 5 * fall)
    light.visible = fall < 0.15
    cab.position.y = -700 * fall * fall
    cab.rotation.z = 3 * fall
    for (let i = 0; i < 2; i++) {
      const side = 2 * i - 1
      brushes[i].position.set(side * (118 + 700 * fall), -40 + 300 * fall - 900 * fall * fall, 6)
      brushes[i].rotation.z = -3 * side * phase
    }
    // A gulp at each hit; missed, he sweeps on round the corner.
    scale.set(0.41 + 0.04 * jolt, 0.41 - 0.04 * jolt, 0.41)
    position.set(9 * Math.sin(phase) + 300 * away, 3 * Math.sin(4 * phase) - 32, 0)
    rotation.z = 0.06 * Math.sin(2 * phase) - 0.3 * away
  },
  burst: nightBurst([LIGHT, HIVIS], 'shatter', { up: 40 }),
}
