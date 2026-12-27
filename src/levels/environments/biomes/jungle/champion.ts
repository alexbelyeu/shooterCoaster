import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const STONE = '#d9c08a'
const JADE = '#18e08a'
const GOLD = '#ffc21a'
const TONGUE = '#ff3f86'
const DARK = '#5a1030'
/** The tongue's length unrolled, and the roll's radius while it is all rolled up. */
const LENGTH = 210
const ROLL = 24

/** A stone frog on a lily pad with his tongue rolled up (#2655): every hit unrolls more of it, till it takes the toucans round him. */
export const champion: Champion = {
  label: 'Cat Got Your Tongue?',
  from: 30, // once the idol is out of the passage and the car behind the falls
  seconds: 4.1,
  ahead: 240,
  tempo: 1.5,
  up: 0,
  clear: 50, // he hops along the ground, and the Bloom's ribs hide less of him low down
  targets: [{ x: 0, y: 10, radius: 100, hits: 7 }],
  build: () => [
    sunShaded(
      mergePainted([
        paintedBall(STONE, [0, -10, -10], [84, 66, 48]),
        paintedBall(STONE, [0, 40, 10], [76, 40, 42]),
        // His mouth, wide enough for a toucan.
        paintedBall(DARK, [0, 24, 32], [58, 12, 26]),
        ...eyes(DARK, 42, 87, 34),
        ...[-1, 1].flatMap((s) => [
          paintedBall(STONE, [42 * s, 82, 10], [25, 28, 24]),
          paintedBall(STONE, [88 * s, -34, 0], [34, 44, 34]),
          paintedBall(JADE, [92 * s, -30, 26], [16, 20, 12]),
          paintedBall(GOLD, [58 * s, -72, 34], [30, 10, 20]),
        ]),
      ]),
    ),
    // The tongue hangs from its root, so stretching it unrolls it.
    painted(new THREE.BoxGeometry(44, 1, 6), TONGUE, [0, -0.5, 0]),
    mergePainted([
      painted(new THREE.CylinderGeometry(1, 1, 48, 12), TONGUE, [0, 0, 0], [0, 0, Math.PI / 2]),
      painted(new THREE.CylinderGeometry(0.6, 0.6, 50, 8), DARK, [0, 0, 0], [0, 0, Math.PI / 2]),
    ]),
    painted(new THREE.CylinderGeometry(130, 110, 12, 11), '#7fd82a', [0, -86, 0], [0, 0, 0], [1, 1, 0.45]),
  ],
  pose({ children, position, rotation, scale }, { phase, left, jolt, fall, away }) {
    const out = 1 - left
    const beat = Math.sin(2.5 * phase)
    // Beaten, all of it whips up over his head and hauls him off his pad.
    const whip = Math.min(1, 6 * fall)
    const long = 14 + LENGTH * out
    const swing = Math.PI * whip + 0.2 * out * beat
    const thick = ROLL * Math.sqrt(left) + 7
    const [, tongue, roll, pad] = children
    tongue.position.set(0, 26, 50)
    tongue.scale.y = long
    tongue.rotation.z = swing
    roll.position.set(long * Math.sin(swing), 26 - long * Math.cos(swing), 50)
    roll.scale.set(1, thick, thick)
    // He hops in from the right and off again there, clear of the rope bridge.
    const hop = 40 * Math.abs(beat)
    const haul = 2600 * Math.max(0, fall - 0.15) ** 2
    pad.position.y = -hop - 2 * haul
    position.set(900 * away, hop + haul, 0)
    scale.y = 1 - 0.12 * jolt
    rotation.z = 0.08 * beat
  },
  blast: { reach: 1.2, targets: 3 },
  burst: nightBurst([JADE, GOLD, STONE], 'crunch', { shape: 'chunk', up: 40, gravity: 60 }),
}
