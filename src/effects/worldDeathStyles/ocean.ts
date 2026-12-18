/** Death styles only the ocean world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, KRAKEN_SPLASH_DEATH_STYLE } from '@/effects/deathStyles'

/** Ocean's breaching whale crashing back (#793), ~3.7 km off: the Kraken's splash, a plume ~300 units high. */
export const WHALE_SPLASH_DEATH_STYLE: DeathStyle = { ...KRAKEN_SPLASH_DEATH_STYLE, scale: 10 }

/** The freed whale ramming the Kraken under the sea (#1486): a cloud of bubbles bursting out of the blow and rising. */
export const WHALE_RAM_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 60, colors: ['#ffffff', '#d8fbff', '#8ff0ff'], glow: 1.6, speed: [20, 70], up: 20, drag: 1.8, gravity: -40, size: 4, hold: 0.4 }),
    layer({ shape: 'drop', count: 16, colors: ['#eafcff', '#9ff4ff'], glow: 1.2, speed: [40, 90], drag: 2.2, gravity: -20, size: 3, hold: 0.2 }),
  ],
  lifetime: 2.2, scale: 3, lift: 0, flash: 0, flashColor: '#ffffff', sound: 'splash',
}
