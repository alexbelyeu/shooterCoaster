/** Death styles only the gym world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer } from '@/effects/deathStyles'

/** A Medusa snake: a sparkle in a puff of chalk, a few green and gold scales; nothing falls (a toy, never graphic). */
export const MEDUSA_SNAKE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 26, colors: ['#ffffff', '#efeee8', '#dcdad2'], glow: 1.2, speed: [12, 60], up: 15, drag: 2.6, gravity: 6, size: 6, hold: 0.5 }),
    layer({ shape: 'confetti', count: 12, colors: ['#2fb36a', '#7cc63a', '#ffc845'], glow: 1.5, speed: [30, 80], up: 25, drag: 2.8, gravity: 30, size: 3.5, spin: 8, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffffff', '#ffe27a'], glow: 4, speed: [60, 150], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.9, scale: 2, lift: 0, flash: 4, flashColor: '#fff2c0', sound: 'chalk',
}

/** The Medusa laughing back into the star: a big chalk cloud with gold glints, a few at once over her. */
export const MEDUSA_CHALK_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 34, colors: ['#ffffff', '#f3f1ea', '#dedbd2'], glow: 1.15, speed: [15, 75], up: 30, drag: 2, gravity: 8, size: 8, hold: 0.5 }),
    layer({ shape: 'spark', count: 14, colors: ['#ffd23f', '#ffffff', '#c46bff'], glow: 4, speed: [50, 140], drag: 2.5, size: 2.2 }),
  ],
  lifetime: 2.2, scale: 3.5, lift: 0, flash: 6, flashColor: '#ffe9a0', sound: 'chalk',
}
