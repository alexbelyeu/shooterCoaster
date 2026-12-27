import * as THREE from 'three'
import type { EncorePrizes } from '../../shared/Encore'
import { eyes, mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { HAULED } from './encore.hot'

const CHALK = '#fff'

/** The gear that went to stone with its climbers, bright again as she falls (#2695): carabiners, then a chalk bag with eyes. Orange and pink, clear of the dark blue hall and its pale windows. */
export const encore: EncorePrizes = {
  label: 'Grab the Gear!',
  motion: HAULED,
  prize: () => mergePainted([
    painted(new THREE.TorusGeometry(0.8, 0.22, 6, 14), '#ff8a1f', undefined, undefined, [0.6, 1.1, 1]),
  ]),
  last: () => mergePainted([
    painted(new THREE.CylinderGeometry(25, 21, 48, 14), '#ff5c8a', [0, -8, 0]),
    painted(new THREE.TorusGeometry(24, 6, 6, 14), '#ffd23f', [0, 16, 0], [1.57, 0, 0]),
    paintedBall(CHALK, [0, 18, 0], [21, 14, 21]),
    ...eyes('#000', 10, -2, 21),
  ]).scale(0.03, 0.03, 0.03),
}
