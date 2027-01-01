import * as THREE from 'three'
import { smoothstep } from '@/utils/ease'
import type { Champion } from '../../shared/champion'
import { lightDisc } from '../../shared/lightDisc'
import { nightBurst } from '../../shared/nightSight'
import { eyes, mergePainted, painted, paintedBall, sunShaded } from '../../shared/paintedParts'

const LAPIS = '#1746c8'
const GOLD = '#ffc21a'
const SUN = '#fff06a'

/** Seconds into the fight he sinks and raises his wings: steady fire has him down by about now. */
const DUSK_AT = 2.3

/** The slabs of baked sand caked round the sun: a thick one in the middle, two shots, and six about it, one each. */
const SLABS = Array.from({ length: 7 }, (_, i) => ({ x: i && 50 * Math.sin(i * 1.047), y: i && 50 * Math.cos(i * 1.047), radius: 36, hits: i ? 1 : 2 }))

/** The scarab that carries the sun over the sky (#2655), caked in sand: shots knock the slabs off, and more of the light shows. The crust is dark, to stand out from the bright horizon he rises over (#3151). */
export const champion: Champion = {
  label: 'Sunrise!',
  from: 22.6,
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
    lightDisc(SUN, GOLD, 72, 128, 12),
    // His wings, banded like the tomb's paintings.
    ...[-1, 1].map((s) =>
      mergePainted([GOLD, '#10207a', '#b02818', '#0c6a68'].map((color, i) => painted(new THREE.CircleGeometry([190, 180, 120, 80][i], 9, -0.6, 1.6), color, [0, 40, i - 62], [0, 0, 0], [s, 1, 1]))),
    ),
    ...SLABS.map((_, i) => sunShaded(painted(new THREE.DodecahedronGeometry(34), '#5a3018', [0, 0, 0], [i, i, 0], [1, 1, 0.6]))),
  ],
  pose({ children, position, rotation }, { age, phase, left, out, fall, away }) {
    // Under its crust to begin with, its rays out past it by the last slab.
    // Set back, never over the slabs left on it (`champion.test.ts`).
    children[1].position.z = -24
    children[1].rotation.z = 0.5 * phase
    children[1].scale.setScalar(1.08 - 0.36 * left + 0.5 * fall)
    children[2].rotation.y = 0.5 * Math.sin(9 * phase)
    children[3].rotation.y = -children[2].rotation.y
    // Shot slowly, he sinks with the sun and raises his wings over the sky, so the picture changes (#3276).
    const dusk = smoothstep((age - fall - DUSK_AT) / 0.5)
    for (let i = 2; i < 4; i++) {
      children[i].scale.setScalar(1 + 1.4 * dusk)
      children[i].rotation.z = (i * 1.2 - 3) * dusk
    }
    children[1].scale.multiplyScalar(1 + 0.4 * dusk)
    SLABS.forEach(({ x, y }, i) => {
      const gone = Math.max(0, out[i])
      children[4 + i].position.set(x * (1 + 2 * gone), y - 420 * gone * gone, 60 * gone)
      children[4 + i].rotation.x = 5 * gone
    })
    position.set(24 * Math.sin(1.4 * phase) + 460 * away, 160 * away + 190 * fall * fall - 85 * dusk, 0)
    rotation.z = 0.08 * Math.sin(1.4 * phase)
  },
  burst: nightBurst([SUN, GOLD], 'zap', { shape: 'spark', up: 40 }),
}
