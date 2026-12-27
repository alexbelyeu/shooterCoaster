import * as THREE from 'three'
import type { EncorePrizes } from '../../shared/Encore'
import { eyes, mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { HAULED } from './encore.hot'

const CHALK = '#ffffff'

/** The gear that went to stone with its climbers, bright again as she falls (#2695): carabiners, then a chalk bag with eyes. Orange and pink, clear of the dark blue hall. */
export const encore: EncorePrizes = {
  label: 'Grab the Gear!',
  motion: HAULED,
  prize: () => mergePainted([
    painted(new THREE.TorusGeometry(0.75, 0.19, 6, 14), '#ff8a1f', undefined, undefined, [0.8, 1.1, 1]),
    painted(new THREE.CylinderGeometry(0.27, 0.27, 0.75, 8), '#ffffff', [0.6, 0, 0]),
  ]),
  last: () => mergePainted([
    painted(new THREE.CylinderGeometry(25, 21, 48, 14), '#ff5c8a', [0, -8, 0]),
    painted(new THREE.TorusGeometry(24, 6, 6, 14), '#ffd23f', [0, 16, 0], [Math.PI / 2, 0, 0]),
    paintedBall(CHALK, [0, 18, 0], [21, 14, 21]),
    ...eyes('#000', 10, -2, 21),
  ]).scale(0.03, 0.03, 0.03),
}
