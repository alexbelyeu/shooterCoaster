import * as THREE from 'three'
import type { Champion } from '../../shared/champion'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const LAPIS = '#1746c8'
const GOLD = '#ffc21a'
const SUN = '#fff06a'

/** The slabs of baked sand caked round the sun: a thick one in the middle, two shots, and six about it, one each. */
const SLABS = Array.from({ length: 7 }, (_, i) => ({ x: i && 50 * Math.sin(i * 1.047), y: i && 50 * Math.cos(i * 1.047), radius: 36, hits: i ? 1 : 2 }))

/** The scarab that carries the sun over the sky (#2655), caked in sand: shots knock the slabs off, and more of the light shows. */
export const champion: Champion = {
  label: 'Sunrise!',
  from: 22.7,
  seconds: 4.2, // down or leaving before the dune slip's crack can be shot
  ahead: 260,
  tempo: 2,
  up: 0,
  targets: SLABS,
  glow: 1,
  build: () => [
    // He holds it out before him and looks over the top.
    sunShaded(
      mergePainted([
        paintedBall(LAPIS, [0, 58, -77], [52, 70, 24]),
        paintedBall(LAPIS, [0, 104, -40], [32, 24, 22]),
        painted(new THREE.CylinderGeometry(30, 18, 18, 5), GOLD, [0, 126, -40]),
        ...eyes('#101030', 14, 108, -20),
        ...[-1, 1].map((s) => paintedBall(LAPIS, [66 * s, 46, -12], [9, 40, 9])),
      ]),
    ),
    // Set back, so it grows about its front and never over the slabs left on it (`champion.test.ts`).
    mergePainted([
      paintedBall(SUN, [0, 0, -40], [72, 72, 50]),
      // Four triangles make a star of twelve rays.
      ...[0, 1, 2, 3].map((i) => painted(new THREE.CircleGeometry(108, 3), GOLD, [0, 0, -40], [0, 0, i * 0.5236])),
    ]),
    // His wings, banded like the tomb's paintings.
    ...[-1, 1].map((s) =>
      mergePainted(['#19d0b8', GOLD, '#e0402a'].map((color, i) => painted(new THREE.CircleGeometry(180 - 36 * i, 9, 0, 1), color, [0, 40, i - 62], [0, 0, 0], [s, 1, 1]))),
    ),
    ...SLABS.map((_, i) => sunShaded(painted(new THREE.DodecahedronGeometry(34), '#d08a3a', [0, 0, 0], [i, i, 0], [1, 1, 0.6]))),
  ],
  pose({ children, position, rotation }, { phase, left, out, fall, away }) {
    // Under its crust to begin with, its rays out past it by the last slab.
    children[1].rotation.z = 0.5 * phase
    children[1].scale.setScalar(1.08 - 0.36 * left + 0.5 * fall)
    children[2].rotation.y = 0.5 * Math.sin(9 * phase)
    children[3].rotation.y = -children[2].rotation.y
    SLABS.forEach(({ x, y }, i) => {
      const gone = Math.max(0, out[i])
      children[4 + i].position.set(x * (1 + 2 * gone), y - 420 * gone * gone, 60 * gone)
      children[4 + i].rotation.x = 5 * gone
    })
    position.set(24 * Math.sin(1.4 * phase) + 460 * away, 160 * away + 190 * fall * fall, 0)
    rotation.z = 0.08 * Math.sin(1.4 * phase)
  },
  burst: nightBurst([SUN, GOLD], 'zap', { shape: 'spark', up: 40 }),
}
