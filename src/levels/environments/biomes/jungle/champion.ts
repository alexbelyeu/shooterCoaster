import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const STONE = '#d9c08a'
const JADE = '#18e08a'
const GOLD = '#ffc21a'
const TONGUE = '#ff3f86'
const DARK = '#5a1030'
/** What unrolling adds to the tongue, and how far aside it swings by then (radians): longer or straighter down, its end is in the ground (#2831). */
const LENGTH = 100
const ASIDE = 0.85
/** What unrolling takes off the roll's radius: any thicker and he would hide his target's middle from the review's sight test. */
const ROLL = 24

/** A stone frog on a lily pad with his tongue rolled up (#2655): every hit unrolls more of it, till it takes the toucans round him. */
export const champion: Champion = {
  label: 'Cat Got Your Tongue?',
  from: 30, // once the idol is out of the passage and the car behind the falls
  seconds: 4.1,
  ahead: 240,
  tempo: 1.5,
  up: 0,
  clear: 60, // he hops along the ground, and the Bloom's ribs hide less of him low down
  targets: [{ x: 0, y: 0, radius: 100, hits: 7 }],
  build: () => [
    sunShaded(
      mergePainted([
        paintedBall(STONE, [0, 2, -10], [84, 62, 48]),
        paintedBall(STONE, [0, 52, 10], [76, 42, 42]),
        paintedBall(DARK, [0, 24, 32], [58, 12, 26]),
        ...eyes(DARK, 42, 98, 36),
        ...[-1, 1].flatMap((s) => [
          paintedBall(STONE, [42 * s, 103, 10], [26, 30, 26]),
          paintedBall(STONE, [88 * s, -18, 0], [34, 42, 34]),
        ]),
      ]),
    ),
    // The tongue hangs from its root, so stretching it unrolls it.
    painted(new THREE.BoxGeometry(44, 1, 6), TONGUE, [0, -0.5, 0]),
    painted(new THREE.CylinderGeometry(1, 1, 48, 12), TONGUE, [0, 0, 0], [0, 0, Math.PI / 2]),
    painted(new THREE.CylinderGeometry(130, 110, 18, 11), '#7fd82a', [0, -59, 0], [0, 0, 0], [1, 1, 0.45]),
  ],
  pose({ children, position }, { age, phase, left, fall, away }) {
    const out = 1 - left
    const beat = Math.sin(2.5 * phase)
    const whip = Math.min(1, 6 * fall)
    const long = 14 + LENGTH * out
    const swing = Math.PI * whip + out * (ASIDE + 0.2 * beat) * (1 - whip)
    const thick = ROLL * Math.sqrt(left) + 7
    const [, tongue, roll, pad] = children
    tongue.position.set(0, 17, 50)
    tongue.scale.y = long
    tongue.rotation.z = swing
    roll.position.set(long * Math.sin(swing), 17 - long * Math.cos(swing), 50)
    roll.scale.set(1, thick, thick)
    // He hops in from the right and off again there, clear of the rope bridge.
    const hop = 40 * Math.abs(beat)
    const haul = 2600 * Math.max(0, fall - 0.15) ** 2
    // The ledge before the gorge stands higher than his path clears: the pad rides up his belly over it.
    pad.position.y = 25 * Math.max(0, 1 - (age / 0.6 - 1.2) ** 2) - hop - 2 * haul
    position.set(900 * away, hop + haul, 0)
  },
  blast: { reach: 1.2, targets: 3 },
  burst: nightBurst([JADE, GOLD, STONE], 'crunch', { shape: 'chunk', up: 40, gravity: 60 }),
}
