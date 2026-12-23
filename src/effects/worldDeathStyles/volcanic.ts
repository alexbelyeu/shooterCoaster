/** Death styles only the volcanic world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, LAVA_CHUNKS, LAVA_SPARKS, figure, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** The Magma Titan's vents, heart and crown: a lava golem's death, bigger. */
export const TITAN_PART_DEATH_STYLE: DeathStyle = {
  layers: [LAVA_CHUNKS(8), LAVA_SPARKS(40)],
  lifetime: 1.9, scale: 3.4, flash: 8, flashColor: '#ff6a20', sound: 'crunch',
}

/** A Titan weak point opening (#1750): a crack of light, a burst of sparks out of it, before any shot lands. */
export const TITAN_OPEN_DEATH_STYLE: DeathStyle = {
  layers: [layer({ shape: 'spark', count: 28, colors: ['#ffb030', '#fff0c0', '#ff6a10'], glow: 4, speed: [60, 160], up: 40, drag: 1.6, gravity: 90, size: 3, hold: 0.15 })],
  lifetime: 0.9, scale: 3, flash: 6, flashColor: '#ffd080', sound: 'hiss',
}

/** A hit on a Titan weak point that leaves it standing: sparks off it, over the white hit flash. */
export const TITAN_HIT_DEATH_STYLE: DeathStyle = {
  layers: [LAVA_SPARKS(18)],
  lifetime: 0.7, scale: 2.4, flash: 3, flashColor: '#ffb060', sound: 'crunch',
}

/** The Titan breaking apart: the pool's biggest lava-chunk burst, a few at once over its body. */
export const TITAN_BREAK_DEATH_STYLE: DeathStyle = {
  layers: [LAVA_CHUNKS(12), LAVA_SPARKS(48)],
  lifetime: 2.6, scale: 6, flash: 10, flashColor: '#ffb060', sound: 'crunch',
}

/** A lava bomb shot in the air (#1377): the Titan's break burst with a bright flash, so the airburst reads over its kills. */
export const LAVA_BOMB_AIRBURST_DEATH_STYLE: DeathStyle = { ...TITAN_BREAK_DEATH_STYLE, lifetime: 2, scale: 5, flash: 12, flashColor: '#ffc070' }

/** Lava heaving where the Titan climbs out: sparks and a few clots, no flash. */
export const LAVA_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 36, colors: ['#ff6a10', '#ff3a08', '#ffb030'], glow: 3, speed: [20, 90], up: 110, drag: 1, gravity: 160, size: 3.2, hold: 0.3 }),
    layer({ shape: 'chunk', count: 6, colors: ['#ff6a10', '#4a2414'], speed: [20, 60], up: 90, drag: 0.5, gravity: 170, size: 7, spin: 4, hold: 0.7 }),
  ],
  lifetime: 1.6, scale: 3, sound: 'hiss',
}

/** A fire imp diving into a lava golem's cracks (#1611), and a hit spending one it swallowed: the heave's sparks, smaller, and a small warm flash. */
export const GOLEM_FEED_DEATH_STYLE: DeathStyle = { ...LAVA_BURST_DEATH_STYLE, scale: 1.6, flash: 2.5, flashColor: '#ffb060' }

/** The Inferno's Showstopper: a fountain of lava, arcing over either side of its vent and throwing up rock. */
const fountain: BlastForm = (p, jitter, v) => {
  const x = (p % 6) / 2 - 1.25
  const s = jitter()
  v.x = x * s
  v.y = 4.6 * s - 3.2 * s * s * (0.8 + 0.5 * Math.abs(x)) - 1
  return Math.atan2(4.6 - 6.4 * s, x) - Math.PI / 2
}
export const showstopper: DeathLayer[] = [
  figure('feather', ['#ff6a10', '#ff3a08', '#ffb030'], 12, fountain, { gravity: 30 }),
  figure('feather', ['#ff6a10', '#ff3a08'], 8, fountain, { gravity: 30 }),
  { ...LAVA_CHUNKS(12), up: 140 },
]
