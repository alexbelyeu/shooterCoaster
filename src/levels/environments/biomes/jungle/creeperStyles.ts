import { layer, type DeathStyle } from '@/effects/deathStyles'

// In the jungle's own chunk (not `effects/deathStyles.ts`, shared JS): only `Creepers.tsx` plays them.
const CREEPER_LEAVES = ['#2f6a22', '#4f8f2e', '#9ccc3a']

/** Level 8's creeper cut at its knot (#1415): leaves and the seed pod's orange husk thrown off, a puff of spores. */
export const CREEPER_CUT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'feather', count: 24, colors: CREEPER_LEAVES, glow: 1, speed: [25, 80], up: 20, drag: 3, gravity: 18, size: 7, spin: 8, hold: 0.6 }),
    layer({ shape: 'chunk', count: 8, colors: ['#e8662a', '#c4421e'], speed: [30, 75], up: 35, drag: 0.8, gravity: 120, size: 4, spin: 9, hold: 0.5 }),
    layer({ shape: 'mote', count: 12, colors: ['#f2e6a0'], glow: 1.3, speed: [10, 35], drag: 2.5, gravity: -4, size: 3, hold: 0.2 }),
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
