import * as THREE from 'three'
import { stuff } from '@/effects/deathStyles'
import type { EncorePrizes } from '../../shared/Encore'
import { mergePainted, painted, paintedBall } from '../../shared/paintedParts'

/** The tomb's gold he had buried (#2686): coins, then a golden scarab, wings out. */
export const encore: EncorePrizes = {
  label: 'Grab the Gold!',
  burst: [stuff('coin', 30, 7, ['#ffc21a', '#ffa200', '#fff0a0']), stuff('bead', 10, 3, ['#1fb8a8'])],
  prize: () => mergePainted([
    painted(new THREE.CylinderGeometry(1, 1, 0.24, 16), '#ffc21a', undefined, [Math.PI / 2, 0, 0]),
    painted(new THREE.CylinderGeometry(0.6, 0.6, 0.34, 4), '#fff0a0', undefined, [Math.PI / 2, 0, 0]),
  ]),
  last: () => mergePainted([
    paintedBall('#ffb000', [0, -0.1, 0], [0.5, 0.75, 0.35]),
    paintedBall('#1fb8a8', [0, 0.65, 0], [0.32, 0.25, 0.3]),
    ...[-1, 1].map((s) => painted(new THREE.CircleGeometry(0.9, 9, 0, 1.6), '#ffe070', [s * 0.35, -0.2, 0], undefined, [s, 1, 1])),
  ]),
}
