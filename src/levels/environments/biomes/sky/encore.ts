import * as THREE from 'three'
import { stuff } from '@/effects/deathStyles'
import type { EncorePrizes } from '../../shared/Encore'
import { eyes, mergePainted, painted, paintedBall } from '../../shared/paintedParts'
import { WHIRLS } from './encore.hot'

/** `count` half-round sails, pink and teal in turn, about a gold hub `hub` across, in thirtieths of the prize. */
const pinwheel = (count: number, hub: number) => [
  ...Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2
    return painted(new THREE.CircleGeometry(16, 8, 0, Math.PI), i % 2 ? '#00a88f' : '#ff2f7d', [16 * Math.cos(a), 16 * Math.sin(a), 0], [0, 0, a])
  }),
  paintedBall('#ffd23f', [0, 0, 0], [hub, hub, 6]),
]

/** The pinwheels off the Kite Fortress's rigging (#2695), then its biggest, giddy. Pink and teal, clear of the purple and orange sky and the raiders' red. */
export const encore: EncorePrizes = {
  label: 'Grab the Pinwheels!',
  burst: [stuff('leaf', 40, 6, ['#ff2f7d', '#00a88f', '#ffffff'])],
  motion: WHIRLS,
  prize: () => mergePainted(pinwheel(4, 6)).scale(0.032, 0.032, 0.032),
  last: () => mergePainted([...pinwheel(6, 21), ...eyes('#000', 10, 2, 5)]).scale(0.032, 0.032, 0.032),
}
