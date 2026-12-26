import { Color } from 'three'
import type { CarLivery } from '@/track/carLivery'

const BASALT = '#3a3236'
const HORN = '#8c7468'
const LAVA = new Color(1.7, 0.4, 0.05)

/** A basalt plough: a row of shards with lava between them and a horned drake's head. */
export const car: CarLivery = [
  ['box', LAVA, [0, -1.12, -6], [1.6, 0.12, 0.1]],
  ['cone', BASALT, [0.6, -1.3, -5.8], [0.45, 0.65, 0.4], [0, 0, -0.1]],
  ['cone', BASALT, [1.2, -1.3, -5.8], [0.45, 0.65, 0.4], [0, 0, -0.2]],
  ['cone', BASALT, [1.8, -1.3, -5.8], [0.45, 0.65, 0.4], [0, 0, -0.3]],
  ['tube', BASALT, [0, -1, -5.6], [0.2, 0.5, 0.2], [-0.5, 0, 0]],
  ['ball', BASALT, [0, -0.6, -5.75], [0.3, 0.2, 0.3]],
  ['cone', HORN, [0.3, -0.36, -5.6], [0.1, 0.4, 0.1], [0.5, 0, -0.55]],
  ['ball', LAVA, [0.25, -0.58, -5.8], [0.08, 0.06, 0.1]],
]
