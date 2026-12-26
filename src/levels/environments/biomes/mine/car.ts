import { Color } from 'three'
import type { CarLivery } from '@/track/carLivery'

const IRON = '#59616b'
const PLANK = '#8a5a32'

/** A mine cart: planks in an iron rim, and a lit lantern on its front. */
export const car: CarLivery = [
  ['box', '#3b2a1c', [0, -2, -2.6], [1.8, 0.4, 3.4]],
  ['box', PLANK, [0, -1.75, -6], [1.9, 0.75, 0.12]],
  ['box', PLANK, [1.95, -1.75, -4.2], [0.12, 0.75, 1.9]],
  ['box', IRON, [0, -1, -6], [2.12, 0.1, 0.2]],
  ['box', IRON, [1.95, -1, -4.2], [0.18, 0.1, 1.9]],
  ['box', IRON, [1.2, -1.65, -5.85], [0.14, 0.7, 0.06]],
  ['tube', IRON, [0, -0.85, -6], [0.28, 0.07, 0.28]],
  ['tube', new Color(2.2, 1.2, 0.35), [0, -0.57, -6], [0.2, 0.22, 0.2]],
  ['cone', IRON, [0, -0.25, -6], [0.3, 0.12, 0.3]],
]
