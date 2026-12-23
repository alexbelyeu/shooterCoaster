/** Death styles only the gym world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** A Medusa snake: a sparkle in a puff of chalk, a few green and gold scales; nothing falls (a toy, never graphic). */
export const MEDUSA_SNAKE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 26, colors: ['#ffffff', '#efeee8', '#dcdad2'], glow: 1.2, speed: [12, 60], up: 15, drag: 2.6, gravity: 6, size: 6, hold: 0.5 }),
    layer({ shape: 'confetti', count: 12, colors: ['#2fb36a', '#7cc63a', '#ffc845'], glow: 1.5, speed: [30, 80], up: 25, drag: 2.8, gravity: 30, size: 3.5, spin: 8, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffffff', '#ffe27a'], glow: 4, speed: [60, 150], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.9, scale: 2, flash: 4, flashColor: '#fff2c0', sound: 'chalk',
}

/** The Medusa laughing back into the star: a big chalk cloud with gold glints, a few at once over her. */
/** Her rise and her breaking up: a snake's burst, bigger. */
export const MEDUSA_CHALK_BURST_DEATH_STYLE: DeathStyle = { ...MEDUSA_SNAKE_DEATH_STYLE, scale: 3.5 }

/** The gym's Showstopper: a slap of chalk, a climber's hand printed in it, and holds flying off the wall. */
const hand: BlastForm = (p, _, v) => {
  const finger = p % 5
  polar(v, 0.5 + ((p / 5) | 0) * 0.25, 2.8 - finger * 0.4 - (finger && 0.4))
  v.y -= 0.1
}
const palm: BlastForm = (_, __, v) => {
  v.x *= 0.3
  v.y = v.y * 0.3 - 0.15
}
const CHALK = ['#e8e4dc', '#c8c2b8']
export const showstopper: DeathLayer[] = [
  figure('dust', CHALK, 13, hand),
  figure('dust', CHALK, 18, palm),
  figure('chunk', ['#ff5a4a', '#ffc21a', '#2fb86a', '#3a8fff'], 8, undefined, { spin: 6, gravity: 60 }),
]
