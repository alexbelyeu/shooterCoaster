import * as THREE from 'three'
import { stuff } from '@/effects/deathStyles'
import type { EncorePrizes } from '../../shared/Encore'
import { eyes, mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { SWINGS } from './encore.hot'

const FUR = '#8a3d12'
const FACE = '#ffd9a0'

/** The watermelon left at the temple for its guardian (#2695), in slices, then the monkey who was after it. Pink in a white and green rind, clear of the amber dusk and the gold confetti. */
export const encore: EncorePrizes = {
  label: 'Grab the Melons!',
  burst: [stuff('leaf', 14, 6, ['#0a9a3c', '#7fd13a']), stuff('bead', 14, 4.5, ['#ff2a5c']), stuff('drop', 12, 3, ['#1a0c08'])],
  motion: SWINGS,
  prize: () => mergePainted([
    // Rind, pith and flesh, half discs a unit apart, then the pips.
    ...['#0a9a3c', '#fff', '#ff2a5c'].map((color, k) => painted(new THREE.CircleGeometry(35 - 5 * k, 14, Math.PI, Math.PI), color, [0, 15, k])),
    ...[-1, 0, 1].map((s) => paintedBall('#000', [11 * s, 4 * s * s, 2], [2, 4, 1])),
  ]).scale(0.032, 0.032, 0.032),
  last: () => mergePainted([
    paintedBall(FUR, [0, 0, 0], [26, 25, 20]),
    paintedBall(FACE, [0, 2, 0], [36, 11, 5]), // his ears, out either side of his head
    paintedBall(FACE, [0, -9, 12], [18, 13, 13]),
    ...eyes('#000', 9, 6, 18),
  ]).scale(0.032, 0.032, 0.032),
}
