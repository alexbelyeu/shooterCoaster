/** Death styles only the volcanic world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, LAVA_CHUNKS, LAVA_SPARKS } from '@/effects/deathStyles'

/** The Magma Titan's vents, heart and crown: a lava golem's death, bigger. */
export const TITAN_PART_DEATH_STYLE: DeathStyle = {
  layers: [LAVA_CHUNKS(8), LAVA_SPARKS(40)],
  lifetime: 1.9, scale: 3.4, lift: 0, flash: 8, flashColor: '#ff6a20', sound: 'crunch',
}

/** The Titan breaking apart: the pool's biggest lava-chunk burst, a few at once over its body. */
export const TITAN_BREAK_DEATH_STYLE: DeathStyle = {
  layers: [LAVA_CHUNKS(12), LAVA_SPARKS(48)],
  lifetime: 2.6, scale: 6, lift: 0, flash: 10, flashColor: '#ffb060', sound: 'crunch',
}

/** A lava bomb shot in the air (#1377): the Titan's break burst with a bright flash, so the airburst reads over its kills. */
export const LAVA_BOMB_AIRBURST_DEATH_STYLE: DeathStyle = { ...TITAN_BREAK_DEATH_STYLE, lifetime: 2, scale: 5, flash: 12, flashColor: '#ffc070' }

/** Lava heaving where the Titan climbs out: sparks and a few clots, no flash. */
export const LAVA_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 36, colors: ['#ff6a10', '#ff3a08', '#ffb030'], glow: 3, speed: [20, 90], up: 110, drag: 1, gravity: 160, size: 3.2, hold: 0.3 }),
    layer({ shape: 'chunk', count: 6, colors: ['#ff6a10', '#4a2414'], speed: [20, 60], up: 90, drag: 0.5, gravity: 170, size: 7, spin: 4, hold: 0.7 }),
  ],
  lifetime: 1.6, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'hiss',
}

/** A fire imp diving into a lava golem's cracks (#1611), and a hit spending one it swallowed: the heave's sparks, smaller, and a small warm flash. */
export const GOLEM_FEED_DEATH_STYLE: DeathStyle = { ...LAVA_BURST_DEATH_STYLE, scale: 1.6, flash: 2.5, flashColor: '#ffb060' }
