import { layer, type DeathStyle } from '@/effects/deathStyles'

// In the jungle's own chunk (not `effects/deathStyles.ts`, shared JS): only `Creepers.tsx` plays them.
const CREEPER_LEAVES = ['#2f6a22', '#4f8f2e', '#6fa83a']
const CREEPER_FIBRES = ['#6b5a2e', '#8a7a44', '#4a5a22']

/**
 * Level 8's creeper cut at its knot (#1415): leaves and torn vine fibres thrown off, the seed pod's orange husk, a puff
 * of spores. Small and many, lit no brighter than the leaves round them (#2014: big glowing cards read as paper).
 */
export const CREEPER_CUT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'feather', count: 28, colors: CREEPER_LEAVES, glow: 0.8, speed: [25, 80], up: 20, drag: 3, gravity: 18, size: 3.6, spin: 8, hold: 0.6 }),
    layer({ shape: 'feather', count: 18, colors: CREEPER_FIBRES, glow: 0.8, speed: [30, 90], up: 15, drag: 2.5, gravity: 30, size: 2.4, spin: 12, hold: 0.5 }),
    layer({ shape: 'chunk', count: 8, colors: ['#e8662a', '#c4421e'], speed: [30, 75], up: 35, drag: 0.8, gravity: 120, size: 2.6, spin: 9, hold: 0.5 }),
    layer({ shape: 'dust', count: 6, colors: ['#c9c98a', '#a8b070'], speed: [8, 25], drag: 2.5, gravity: -4, size: 4, hold: 0.3 }),
  ],
  lifetime: 1.8, scale: 1.4, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'snap',
}

/** The car tearing through a creeper (#1415): a burst of big leaves slapped across the view, just ahead of the seat. */
export const CREEPER_SNAG_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'feather', count: 40, colors: CREEPER_LEAVES, glow: 1, speed: [15, 50], up: 10, drag: 3.5, gravity: 10, size: 4, spin: 10, hold: 0.5 }),
  ],
  lifetime: 1.2, scale: 1, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'flutter',
}
