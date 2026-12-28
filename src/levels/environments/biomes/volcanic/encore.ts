import * as THREE from 'three'
import { stuff } from '@/effects/deathStyles'
import type { EncorePrizes } from '../../shared/Encore'
import { mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { HOPS } from './encore.hot'

const SHELL = '#3fe0c0'
const SKIN = '#b6f24a'
const BONE = '#fff6d8'
const spot = (x: number, y: number, r: number) => paintedBall(BONE, [x, y, 0.62], [r, r, 0.12])
const shell = (from: number) => painted(new THREE.SphereGeometry(0.75, 14, 6, 0, Math.PI * 2, from, Math.PI / 2), SHELL, [0, -0.2, 0], undefined, [1, from ? 1 : 1.6, 1])

/** The dead dragon's clutch the Titan had been sitting on (#2695): spotted eggs, then one hatching. Mint and lime, clear of the lava's reds and the purple sky. */
export const encore: EncorePrizes = {
  label: 'Grab the Eggs!',
  burst: [stuff('leaf', 18, 6, [SHELL, BONE]), stuff('bead', 22, 3, ['#ff6a10', '#ffb030'], { glow: 2, gravity: -10 })],
  motion: HOPS,
  prize: () => mergePainted([shell(0), shell(Math.PI / 2), spot(-0.25, 0.3, 0.2), spot(0.3, -0.1, 0.24)]),
  last: () => mergePainted([
    // The shell's half, its broken rim in points.
    shell(Math.PI / 2),
    ...[0, 1, 2, 3].map((a) => painted(new THREE.ConeGeometry(0.33, 0.35, 3), SHELL, [0.6 * Math.sin(a * 1.3), -0.07, 0.6 * Math.cos(a * 1.3)])),
    // The hatchling: head, snout, eyes, horns and little wings.
    paintedBall(SKIN, [0, 0.35, 0], [0.45, 0.45, 0.42]),
    paintedBall(SKIN, [0, 0.2, 0.4], [0.27, 0.2, 0.27]),
    ...[-1, 1].flatMap((s) => [
      paintedBall(BONE, [s * 0.2, 0.47, 0.34], [0.15, 0.17, 0.12]),
      painted(new THREE.ConeGeometry(0.11, 0.4, 5), BONE, [s * 0.25, 0.87, 0], [0, 0, -s * 0.3]),
      painted(new THREE.CircleGeometry(0.62, 3), '#ff5fa8', [s * 0.72, 0.35, -0.1], [0, 0, s * 0.35 + (s < 0 ? Math.PI : 0)]),
    ]),
  ]),
}
