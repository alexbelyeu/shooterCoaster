/** Death styles only the ocean world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, KRAKEN_SPLASH_DEATH_STYLE, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** Ocean's breaching whale crashing back (#793), ~3.7 km off: the Kraken's splash, a plume ~300 units high. */
export const WHALE_SPLASH_DEATH_STYLE: DeathStyle = { ...KRAKEN_SPLASH_DEATH_STYLE, scale: 10 }

/** The freed whale ramming the Kraken under the sea (#1486): a cloud of bubbles bursting out of the blow and rising. */
export const WHALE_RAM_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 60, colors: ['#ffffff', '#d8fbff', '#8ff0ff'], glow: 1.6, speed: [20, 70], up: 20, drag: 1.8, gravity: -40, size: 4, hold: 0.4 }),
    layer({ shape: 'drop', count: 16, colors: ['#eafcff', '#9ff4ff'], glow: 1.2, speed: [40, 90], drag: 2.2, gravity: -20, size: 3, hold: 0.2 }),
  ],
  lifetime: 2.2, scale: 3, sound: 'splash',
}

/** The ocean's Showstopper: a wave rearing up and curling over, foam along its lip. */
const wave = (from: number): BlastForm => (p, jitter, v) => {
  const s = from + (p / 48) * (1 + from)
  v.z = from / 3
  return polar(v, 1.1 - 0.75 * s + jitter() * 0.5 * (1 - s), 4.2 - 4.7 * s, 1.6)
}
export const showstopper: DeathLayer[] = [
  figure('drop', ['#1f8fd0', '#2fb8e0', '#0f5fa8'], 14, wave(0)),
  figure('drop', ['#2fb8e0', '#7fe4f4', '#1f8fd0'], 11, wave(0)),
  figure('dust', ['#ffffff', '#c8f8ff'], 13, wave(0.5)),
]
