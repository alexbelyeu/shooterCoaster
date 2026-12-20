/** Death styles only the jungle world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, STONE_CHUNKS, STONE_DUST, GUARDIAN_STONE } from '@/effects/deathStyles'

/** A Temple Guardian glyph shot out: gold sparks off a crack of stone. */
export const GUARDIAN_PART_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(8, 8), layer({ shape: 'spark', count: 36, colors: ['#ffc83a', '#fff0a8', '#ffb020'], glow: 3.5, speed: [40, 140], up: 40, drag: 1.6, gravity: 90, size: 2.6, hold: 0.2 })],
  lifetime: 1.8, scale: 3.4, lift: 0, flash: 8, flashColor: '#ffc83a', sound: 'crunch',
}

/**
 * A shrine mask shot (level 8's dry falls, #2124): the guardian glyph's crack of stone with sparks a third its size, so
 * the masks shot beside the rails throw gold flecks and shaded rubble, not pale squares filling the view.
 */
export const SHRINE_MASK_DEATH_STYLE: DeathStyle = {
  ...GUARDIAN_PART_DEATH_STYLE,
  layers: [STONE_CHUNKS(8, 8), layer({ shape: 'spark', count: 36, colors: ['#ffc83a', '#ffb020'], glow: 3, speed: [40, 140], up: 40, drag: 1.6, gravity: 90, size: 0.8, hold: 0.2 })],
}

/** Its tell, and each slam: dust shaken loose, raining down. */
export const GUARDIAN_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 36, colors: ['#b8b394', '#a39f84', '#c9c3a6'], glow: 0.8, speed: [5, 40], drag: 1.5, gravity: 60, size: 8, hold: 0.4 }),
    layer({ shape: 'chunk', count: 5, colors: GUARDIAN_STONE, speed: [10, 40], drag: 0.3, gravity: 200, size: 5, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.8, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}

/** A hurled block shot: it bursts into stones and dust. */
export const RUBBLE_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(9, 6), STONE_DUST(24, 5)],
  lifetime: 1.5, scale: 1.6, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'crunch',
}
