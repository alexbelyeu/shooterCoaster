import { Color } from 'three'
import type { StationDressing } from '@/track/stationGeometry'

const CHROME = '#c9cede'
const VIOLET = '#4a3f86'
const DARK = '#1a1c30'
const CYAN = new Color(0.2, 1.8, 2.4)
const PINK = new Color(2.4, 0.3, 1.5)

/** A metro platform: a ticket gate with its lit reader and turnstile on the left, a drinks machine on the right, a yellow line along each edge. */
export const station: StationDressing = [
  ...[1.234, -1.234].map((x) => ['box', DARK, [x, -0.05, -1.35], [0.7, 0.02, 4.5]] as const),
  ...[0.64, -0.64].map((x) => ['box', '#ffd23f', [x, -0.04, -1.35], [0.06, 0.02, 4.5]] as const),
  ['box', CHROME, [1.18, 0.2, 2.85], [0.11, 0.26, 0.22]],
  ['box', CYAN, [1.18, 0.48, 2.81], [0.09, 0.02, 0.16]],
  ['box', CYAN, [1.18, 0.26, 2.62], [0.07, 0.07, 0.01]],
  ...[0, 2.1, 4.2].map((turn) => ['box', CHROME, [1.42 + Math.sin(turn) * 0.13, 0.3 + Math.cos(turn) * 0.13, 2.8], [0.03, 0.15, 0.03], [0, 0, -turn]] as const),
  ['box', VIOLET, [-1.1, 0.3, 2.9], [0.3, 0.36, 0.16]],
  ['box', DARK, [-1.03, 0.34, 2.73], [0.2, 0.26, 0.02]],
  ...[0.18, 0.34, 0.5].map((y, i) => ['box', i % 2 ? CYAN : PINK, [-1.03, y, 2.7], [0.16, 0.045, 0.01]] as const),
]
