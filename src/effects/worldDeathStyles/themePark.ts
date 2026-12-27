/** Death styles only the theme park world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { GLINTS, figure, layer, stuff, type DeathLayer, type DeathStyle } from '@/effects/deathStyles'

/** The fair's paper: what the Golden Blimp falls in. */
export const PAPER = [stuff('confetti', 48, 5, ['#ff3355', '#ffd23f', '#33c3ff', '#7cff4f', '#ff7a1a', '#c86bff', '#ffffff'])]

/** The park's Showstopper: a firework, gilt streaks flung out round coloured stars. */
export const showstopper: DeathLayer[] = [
  figure('feather', ['#ffcc55', '#ffaa00', '#ff7a2e'], 11, () => {}, { gravity: 12 }),
  figure('confetti', PAPER[0].colors, 5.5, undefined, { speed: [90, 300], spin: 9, gravity: 24 }),
]

/** Level 1's runaway wheel (#1372) through a stall or into the carousel: lawn dust and splinters of painted board. */
export const PARK_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'dust', count: 10, colors: ['#c8b48a', '#b39d72', '#d9c9a3'], glow: 0.9, speed: [10, 32], up: 14, drag: 1.8, gravity: 5, size: 16, spin: 1, hold: 0.2 }),
    layer({ shape: 'chunk', count: 10, colors: ['#ff4444', '#ffaa00', '#f5e6c8', '#8b5a2b'], speed: [30, 80], up: 90, drag: 0.5, gravity: 170, size: 5, spin: 8, hold: 0.7 }),
  ],
  lifetime: 1.3, scale: 4, sound: 'crunch',
}

/** The Golden Blimp down: soft dust and small gold and crimson splinters (the park dust at this size filled the view with flat slabs, #2256). */
export const BLIMP_CRASH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'dust', count: 14, colors: ['#c8b48a', '#b39d72', '#d9c9a3'], glow: 0.9, speed: [40, 190], up: 70, drag: 1.8, gravity: 10, size: 100, spin: 1, hold: 0.4 }),
    layer({ shape: 'chunk', count: 10, colors: ['#d9a521', '#c8102e', '#8b5a2b'], speed: [90, 260], up: 200, drag: 0.5, gravity: 260, size: 11, spin: 8, hold: 0.7 }),
  ],
  lifetime: 2.4, scale: 1, sound: 'crunch',
}

/** The runaway wheel's axle giving: a puff of steam off the hub and a few sparks. */
export const AXLE_STEAM_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 30, colors: ['#f2f2f2', '#dcdcdc', '#c8c8c8'], glow: 1.1, speed: [10, 50], up: 25, drag: 2, gravity: -14, size: 10, hold: 0.5 }),
    GLINTS(['#ffd27a', '#ffb347']),
  ],
  lifetime: 1.6, scale: 3, flash: 1.5, flashColor: '#ffe0a0', sound: 'snap',
}

/** Ring the Bell's shells left unlit (#1368): the bell not rung, each fizzles on the battery in a grey puff and a few sparks. */
export const SHELL_FIZZLE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 14, colors: ['#8a8d96', '#a4a7ae', '#6c6f78'], glow: 0.4, speed: [5, 25], drag: 2, gravity: -10, size: 7, hold: 0.4 }),
    layer({ shape: 'spark', count: 5, colors: ['#ffb020', '#ff6a10'], glow: 2, speed: [15, 45], drag: 3, size: 1.4 }),
  ],
  lifetime: 1, scale: 2, sound: 'snap',
}
