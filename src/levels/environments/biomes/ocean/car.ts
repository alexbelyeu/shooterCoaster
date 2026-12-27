import type { CarLivery } from '@/track/carLivery'

const CORAL = '#e2503a'

/** A skiff: a limewashed bow under a coral gunwale, and a carved whale's tail standing on its stem. */
export const car: CarLivery = [
  ['box', '#f4ead6', [0.5, -1.5, -5.2], [0.08, 0.4, 1.1], [0, 0.46, 0]],
  ['box', CORAL, [0.5, -1.08, -5.2], [0.14, 0.08, 1.15], [0, 0.46, 0]],
  ['box', '#8a5a32', [0, -1.6, -4.6], [0.7, 0.1, 0.9]],
  ['tube', '#e8b04a', [0, -1, -6], [0.2, 0.15, 0.2]],
  ['tube', CORAL, [0, -0.72, -6], [0.13, 0.24, 0.1]],
  ['ball', CORAL, [0.3, -0.48, -6], [0.37, 0.13, 0.1], [0, 0, 0.4]],
]
