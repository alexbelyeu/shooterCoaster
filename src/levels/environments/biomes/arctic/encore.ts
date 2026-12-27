import * as THREE from 'three'
import type { EncorePrizes } from '../../shared/Encore'
import { mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { WAVES } from './encore.hot'

const WOOL = '#ff3326'
const FLEECE = '#ffffff'

/** The visitors' lost woollens the Yeti had been keeping (#2695): mittens, then a bobble hat. Red and white, clear of the snow, the violet sky and the pink crystals. */
export const encore: EncorePrizes = {
  label: 'Grab the Mittens!',
  motion: WAVES,
  prize: () => mergePainted([
    paintedBall(WOOL, [0, 0.3, 0], [0.6, 0.7, 0.35]),
    paintedBall(WOOL, [0.6, 0.1, 0], [0.25, 0.4, 0.25]),
    painted(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 12), FLEECE, [0, -0.5, 0]),
  ]),
  last: () => mergePainted([
    painted(new THREE.SphereGeometry(0.85, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), WOOL, [0, -0.4, 0], undefined, [1, 1.4, 1]),
    painted(new THREE.CylinderGeometry(0.9, 0.9, 0.4, 12), FLEECE, [0, -0.5, 0]),
    paintedBall(FLEECE, [0, 0.9, 0], [0.35, 0.35, 0.35]),
  ]),
}
