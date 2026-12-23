/** Death styles only the jungle world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, STONE_CHUNKS, STONE_DUST, GUARDIAN_STONE, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'
import { CREEPER_LEAVES } from '@/levels/environments/biomes/jungle/creeperStyles'

/** A Temple Guardian glyph shot out: gold sparks off a crack of stone. */
export const GUARDIAN_PART_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(8, 8), layer({ shape: 'spark', count: 36, colors: ['#ffc83a', '#fff0a8', '#ffb020'], glow: 3.5, speed: [40, 140], up: 40, drag: 1.6, gravity: 90, size: 2.6, hold: 0.2 })],
  lifetime: 1.8, scale: 3.4, flash: 8, flashColor: '#ffc83a', sound: 'crunch',
}

/** Its tell, and each slam: dust shaken loose, raining down. */
export const GUARDIAN_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 36, colors: ['#b8b394', '#a39f84', '#c9c3a6'], glow: 0.8, speed: [5, 40], drag: 1.5, gravity: 60, size: 8, hold: 0.4 }),
    layer({ shape: 'chunk', count: 5, colors: GUARDIAN_STONE, speed: [10, 40], drag: 0.3, gravity: 200, size: 5, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.8, scale: 3, sound: 'crunch',
}

/** A hurled block shot: it bursts into stones and dust. */
export const RUBBLE_DEATH_STYLE: DeathStyle = {
  layers: [STONE_CHUNKS(9, 6), STONE_DUST(24, 5)],
  lifetime: 1.5, scale: 1.6, sound: 'crunch',
}

/** The jungle's Showstopper: a rush of leaves whirling out in a spiral, petals among them. */
const whirl: BlastForm = (p, jitter, v) => polar(v, p / 48, p * 2.2 + jitter(), 1.9)
const LEAVES = [...CREEPER_LEAVES, '#ff5aa0']
export const showstopper: DeathLayer[] = [
  figure('feather', LEAVES, 12, whirl),
  figure('feather', LEAVES, 8, whirl),
]
