import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { clamp01, smoothstep } from '@/utils/ease'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const STONE = '#d9c08a'
const JADE = '#18e08a'
const GOLD = '#ffc21a'
const TONGUE = '#f4607f'
const DARK = '#5a1030'
/** How much nearer and smaller he is than he was drawn: as big in the frame, but in front of the birds and the bridge's spiders that took a beginner's shots at him (#3348). */
const NEAR = 0.5
/** What the hits add to the tongue, and how far aside it swings by then (radians): longer or straighter down, its tip is in the ground (#2831). */
const LENGTH = 70
const ASIDE = 0.85
/** Where he dangles once he is beaten: low on the left, nearer, clear of the line to the bridge's ropes. */
const DANGLE_AT = new THREE.Vector3(-74, -98, 80)
const DANGLE_SCALE = 0.56
/** He dangles only if he falls before this second of his stand. */
const DANGLES_TILL = 3
/** How much longer his own weight pulls the tongue he hangs by: out of the picture at the top. */
const TAUT = 400
/** Seconds from his fall till he is gone: much shorter and the ride review counts no new picture (`MEDIAN_S`, `stillPicture.mjs`). */
const EXIT = 2.1

/** A stone frog on a lily pad with his tongue out (#2655): every hit pulls more of it from his mouth, till it takes the toucans round him. */
export const champion: Champion = {
  label: 'Cat Got Your Tongue?',
  from: 28.3, // as the car comes out of the falls
  seconds: 5.1, // five hits for a beginner's one a second (#3348), and away before the grove
  exit: EXIT,
  ahead: 230 * NEAR,
  tempo: 1.5,
  up: 0,
  clear: 88 * NEAR, // he hops along the ground, and the Bloom's ribs hide less of him low down
  targets: [{ x: 0, y: 0, radius: 100, hits: 5 }],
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
    // The tongue hangs from its root, so stretching it keeps the root in his mouth.
    mergePainted([
      painted(new THREE.CylinderGeometry(28, 21, 1, 12), TONGUE, [0, -0.5, 0], [0, 0, 0], [1, 1, 0.25]),
      paintedBall(DARK, [0, -0.5, 5], [3, 0.5, 3]),
    ]),
    // Its tip, as wide as the tongue's end, hanging from its own middle
    paintedBall(TONGUE, [0, 0, 0], [21, 22, 8]),
    painted(new THREE.CylinderGeometry(130, 110, 18, 11), '#7fd82a', [0, -59, 0], [0, 0, 0], [1, 1, 0.45]),
  ],
  pose({ children, position, rotation, scale }, { age, phase, left, fall, away }) {
    const out = 1 - left
    const beat = Math.sin(2.5 * phase)
    const whip = Math.min(1, 6 * fall)
    // One who falls late, to a beginner, is hauled straight off: dangling, he held that rider's picture 5 s.
    const dangles = age - fall < DANGLES_TILL
    const dangle = dangles ? smoothstep(fall / 0.2) : 0
    const long = 19 + LENGTH * out + TAUT * dangle
    const swing = Math.PI * whip + out * (ASIDE + 0.2 * beat) * (1 - whip)
    const [, tongue, tip, pad] = children
    tongue.position.set(0, 22, 46)
    tongue.scale.set(1 - 0.6 * dangle, long, 1)
    tip.position.set(long * Math.sin(swing), 22 - long * Math.cos(swing), 46)
    tongue.rotation.z = tip.rotation.z = swing
    // He hops in from the right and off again there, clear of the rope bridge.
    const hop = 40 * Math.abs(beat) * (1 - dangle)
    const haul = dangles ? 20000 * Math.max(0, fall - EXIT + 0.18) ** 2 : 2600 * Math.max(0, fall - 0.15) ** 2
    // The ledge before the gorge stands higher than his path clears: the pad rides up his belly over it.
    pad.position.y = 25 * Math.max(0, 1 - (age / 0.6 - 1.2) ** 2) - hop - 2 * haul
    // To the right for two seconds, clear of the line to the bridge's ropes, then across and closer, or one picture holds over 4.5 s (#3348).
    const closer = clamp01(2 * age - 5)
    // Still up after the default player's has fallen, he leaps at a slow player, left and bigger, and stays there, or that picture holds 4.7 s (#3378).
    const late = smoothstep((age - 2.6) / 0.3)
    const sway = Math.min(1.5 * Math.PI, 1.2 * age + 0.9 * late)
    position.set(900 * away + 80 * Math.sin(sway), hop + 12 * (closer + late), 0)
    // Beaten, he tumbles aside and dangles by his tongue till it hauls him off, or the default player's picture holds 5 s (#3370).
    position.lerp(DANGLE_AT, dangle)
    position.x += 14 * fall * dangle
    position.y += 24 * fall * dangle + haul
    position.multiplyScalar(NEAR)
    scale.setScalar(NEAR * THREE.MathUtils.lerp(1 + 0.3 * closer + 0.25 * late, DANGLE_SCALE, dangle))
    rotation.z = dangle * (2 * Math.PI + 0.3 * Math.sin(5 * fall))
  },
  open: (age) => age > 0.25, // the falls are still over him, and a hit then has a fast player beat him in under 1.5 s
  blast: { reach: 1.2, targets: 3 },
  burst: nightBurst([JADE, GOLD, STONE], 'crunch', { shape: 'chunk', up: 40, gravity: 60 }),
}
