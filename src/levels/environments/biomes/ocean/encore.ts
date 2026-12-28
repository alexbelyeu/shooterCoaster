import * as THREE from 'three'
import { stuff } from '@/effects/deathStyles'
import type { EncorePrizes } from '../../shared/Encore'
import { mergePainted, painted, paintedBall } from '../../shared/paintedParts'

/** What the Kraken had sunk (#2686): pearls in their gold shells, then the treasure chest. */
export const encore: EncorePrizes = {
  label: 'Grab the Treasure!',
  burst: [stuff('bead', 18, 5, ['#fff4ea', '#ffd0dc']), stuff('drop', 22, 3.5, ['#7ff0ff', '#1f9fe0'], { gravity: 40 })],
  prize: () => mergePainted([
    paintedBall('#fff4ea', [0, 0.1, 0], [0.7, 0.7, 0.7]),
    painted(new THREE.ConeGeometry(1, 0.7, 9, 1, true), '#ffb020', [0, -0.55, 0], [Math.PI, 0, 0]),
  ]),
  last: () => mergePainted([
    painted(new THREE.BoxGeometry(1.7, 0.8, 1.1), '#8a4a1c', [0, -0.4, 0]),
    painted(new THREE.CylinderGeometry(0.55, 0.55, 1.7, 10), '#a45a22', [0, 0.15, 0], [0, 0, Math.PI / 2]),
    painted(new THREE.BoxGeometry(1.8, 0.2, 1.2), '#ffd23f'),
    painted(new THREE.BoxGeometry(0.35, 0.5, 1.3), '#ffd23f', [0, -0.1, 0]),
  ]),
}
