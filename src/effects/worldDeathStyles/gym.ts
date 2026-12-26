/** Death styles only the gym world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { chalk, type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** A Medusa snake: a sparkle in a puff of chalk, a few green and gold scales; nothing falls (a toy, never graphic). */
export const MEDUSA_SNAKE_DEATH_STYLE: DeathStyle = {
  layers: [
    chalk(['#ffffff', '#efeee8', '#dcdad2']),
    layer({ shape: 'confetti', count: 12, colors: ['#2fb36a', '#7cc63a', '#ffc845'], glow: 1.5, speed: [30, 80], up: 25, drag: 2.8, gravity: 30, size: 3.5, spin: 8, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffffff', '#ffe27a'], glow: 4, speed: [60, 150], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.9, scale: 2, flash: 4, flashColor: '#fff2c0', sound: 'chalk',
}

/** Her rise and her breaking up: a snake's burst, bigger, its chalk hanging as long as the rest. */
export const MEDUSA_CHALK_BURST_DEATH_STYLE: DeathStyle = {
  ...MEDUSA_SNAKE_DEATH_STYLE,
  layers: MEDUSA_SNAKE_DEATH_STYLE.layers.map((l) => ({ ...l, life: undefined })),
  scale: 3.5,
}

/** The gym's Showstopper: a slap of chalk, a climber's hand printed in it, and holds flying off the wall. */
/** Thumb first: where each leaves the palm, which way it points (rad) and how long it is. */
const FINGERS = [[-0.3, -0.5, 2.5, 0.65], [-0.29, -0.05, 1.85, 0.72], [-0.1, 0, 1.65, 0.88], [0.1, 0, 1.45, 0.82], [0.28, -0.08, 1.2, 0.62]]
const hand: BlastForm = (p, _, v) => {
  const [x, y, a, length] = FINGERS[p % 5]
  const roll = polar(v, (length * p) / 47, a)
  v.x += x
  v.y += y
  return roll
}
const palm: BlastForm = (p, _, v) => {
  v.x = ((p % 7) / 6 - 0.5) * 0.62
  v.y = ((p / 7) | 0) * 0.1 - 0.72
  return 0
}
/** Round the hand, never over it. */
const holds: BlastForm = (p, _, v) => polar(v, 1.2, p * 2.4)
const CHALK = ['#e8e4dc', '#c8c2b8']
export const showstopper: DeathLayer[] = [
  figure('mote', CHALK, 8, hand),
  figure('mote', CHALK, 9, palm),
  figure('chunk', ['#ff5a4a', '#ffc21a', '#2fb86a', '#3a8fff'], 8, holds, { spin: 6, gravity: 60 }),
]
