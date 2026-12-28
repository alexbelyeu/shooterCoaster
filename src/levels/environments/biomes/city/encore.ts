import * as THREE from 'three'
import { stuff } from '@/effects/deathStyles'
import type { EncorePrizes } from '../../shared/Encore'
import { eyes, mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { TOSSED } from './encore.hot'

/** A chocolate doughnut in thirtieths of the prize: mint icing on its front, a facet here and there a pink or white sprinkle. */
const doughnut = () => painted(new THREE.TorusGeometry(19, 12, 10, 22), (x, y, z) => {
  const s = Math.sin(x * 7 + y * 13)
  return z < 1 ? '#7a3410' : s > 0.8 ? '#ff2fb0' : s < -0.85 ? '#ffffff' : '#5dffa8'
})

/** What the police helicopter was full of (#2695): doughnuts, then the sergeant. Mint, which no lit window or sign behind them is. */
export const encore: EncorePrizes = {
  label: 'Grab the Doughnuts!',
  burst: [stuff('drop', 40, 5, ['#ff2fb0', '#5dffa8', '#ffffff', '#ffd21a'])],
  motion: TOSSED,
  prize: () => doughnut().scale(0.032, 0.032, 0.032),
  last: () => mergePainted([
    doughnut(),
    ...eyes('#000', 11, 6, 11),
    paintedBall('#2638c8', [0, 28, 0], [25, 11, 16]),
    paintedBall('#000', [0, 20, 12], [23, 4, 9]),
    paintedBall('#ffd21a', [0, 29, 14], [6, 6, 4]),
  ]).scale(0.032, 0.032, 0.032),
}
