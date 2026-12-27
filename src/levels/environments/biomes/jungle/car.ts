import type { CarLivery } from '@/track/carLivery'
import { BRIDGE_WOOD } from './jungleProps'

const GOLD = '#ffc62e'

/** A dugout: a log banded in red, which the green rails and ferns don't swallow, and a carved jaguar's head in a jade collar. */
export const car: CarLivery = [
  ['ball', BRIDGE_WOOD, [0, -1.75, -5.3], [1.8, 0.8, 1]],
  ['hoop', '#d83a2c', [0, -1.75, -5.6], [1.8, 0.84, 2.5]],
  ['tube', BRIDGE_WOOD, [0, -0.85, -5.7], [0.18, 0.2, 0.18]],
  ['tube', '#2fae7a', [0, -0.72, -5.7], [0.27, 0.09, 0.27]],
  ['ball', GOLD, [0, -0.42, -5.8], [0.32, 0.26, 0.32]],
  ['cone', GOLD, [0.22, -0.2, -5.75], [0.13, 0.16, 0.08], [0, 0, -0.3]],
]
