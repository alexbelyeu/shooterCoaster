import { Color } from 'three'
import type { CarLivery } from '@/track/carLivery'

const CHROME = '#aeb8cc'

/** A night cruiser: a low violet wedge under a magenta light bar, no enemy's colour, and a chrome hawk with its wings up. */
export const car: CarLivery = [
  ['box', '#4a3f86', [0, -1.35, -5], [1.8, 0.2, 1.2], [0.2, 0, 0]],
  ['box', CHROME, [1.8, -1.2, -5], [0.1, 0.3, 1.2], [0.2, 0, 0]],
  ['box', new Color(2.4, 0.3, 1.5), [0, -0.9, -6.1], [1.8, 0.06, 0.06]],
  ['ball', CHROME, [0, -0.72, -5.8], [0.17, 0.2, 0.5], [0.3, 0, 0]],
  ['ball', CHROME, [0, -0.45, -6.1], [0.12, 0.12, 0.16]],
  ['box', CHROME, [0.45, -0.5, -5.6], [0.45, 0.06, 0.2], [0, -0.5, 0.65]],
]
