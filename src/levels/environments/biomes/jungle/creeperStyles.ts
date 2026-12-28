import { layer, type DeathStyle } from '@/effects/deathStyles'

// In the jungle's own chunk (not `effects/deathStyles.ts`, shared JS): only `Creepers.tsx` plays them.
export const CREEPER_LEAVES = ['#2f6a22', '#4f8f2e', '#6fa83a']
const CREEPER_FIBRES = ['#6b5a2e', '#8a7a44', '#4a5a22']

/**
 * Level 8's creeper cut at its knot (#1415): leaves and torn vine fibres thrown off, the seed pod's orange husk, a puff
 * of spores. Small and many, lit no brighter than the leaves round them (#2014: big glowing cards read as paper).
 */
export const CREEPER_CUT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('feather', 28, 3.6, CREEPER_LEAVES, [25, 80], { glow: 0.8, up: 20, drag: 3, gravity: 18, spin: 8, hold: 0.6 }),
    layer('feather', 18, 2.4, CREEPER_FIBRES, [30, 90], { glow: 0.8, up: 15, drag: 2.5, gravity: 30, spin: 12, hold: 0.5 }),
    layer('chunk', 8, 2.6, ['#e8662a', '#c4421e'], [30, 75], { up: 35, drag: 0.8, gravity: 120, spin: 9, hold: 0.5 }),
    layer('dust', 6, 4, ['#c9c98a', '#a8b070'], [8, 25], { drag: 2.5, gravity: -4, hold: 0.3 }),
  ],
  lifetime: 1.8, scale: 1.4, sound: 'snap',
}

/** The car tearing through a creeper (#1415): a burst of big leaves slapped across the view, just ahead of the seat. */
export const CREEPER_SNAG_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('feather', 40, 4, CREEPER_LEAVES, [15, 50], { glow: 1, up: 10, drag: 3.5, gravity: 10, spin: 10, hold: 0.5 }),
  ],
  lifetime: 1.2, scale: 1, sound: 'flutter',
}
