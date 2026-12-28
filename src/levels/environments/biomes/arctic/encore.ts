import * as THREE from 'three'
import { stuff } from '@/effects/deathStyles'
import type { EncorePrizes } from '../../shared/Encore'
import { mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { WAVES } from './encore.hot'

const WOOL = '#f32'
const FLEECE = '#fff'

/** The visitors' lost woollens the Yeti had been keeping (#2695): mittens, then a bobble hat. Red and white, clear of the snow, the violet sky and the pink crystals. */
export const encore: EncorePrizes = {
  label: 'Grab the Mittens!',
  burst: [stuff('bead', 26, 4.5, [FLEECE, '#cdf']), stuff('drop', 14, 6, [WOOL])],
  motion: WAVES,
  prize: () => mergePainted([
    paintedBall(WOOL, [0, 0.3, 0], [0.6, 0.7, 0.35]),
    painted(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 12), FLEECE, [0, -0.5, 0]),
  ]),
  last: () => mergePainted([
    paintedBall(WOOL, [0, 0, 0], [0.85, 1.2, 0.85]),
    painted(new THREE.CylinderGeometry(0.9, 0.9, 0.4, 12), FLEECE, [0, -0.5, 0]),
    paintedBall(FLEECE, [0, 0.9, 0], [0.35, 0.35, 0.35]),
  ]),
}
