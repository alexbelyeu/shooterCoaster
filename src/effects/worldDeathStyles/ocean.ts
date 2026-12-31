/** Death styles only the ocean world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, KRAKEN_SPLASH_DEATH_STYLE, figure, polar, type DeathLayer, type BlastForm, stuff } from '@/effects/deathStyles'

/** A jellyfish popped at full charge (#1374): drops flung twice as far as an ordinary one's motes, in its charge's cyan, with a spark ring. */
export const JELLY_CHARGED_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('drop', 34, 3.4, ['#bff8ff', '#7af0ff', '#3fc4ff', '#ff7ae0'], [10, 50], { glow: 1.6, drag: 1.6, gravity: -14, hold: 0.35 }),
    layer('spark', 14, 1.2, ['#ffffff', '#bff8ff'], [70, 120], { glow: 4, drag: 2.2, hold: 0.1 }),
  ],
  lifetime: 2.2, scale: 2, flash: 9, flashColor: '#bff8ff', sound: 'hiss', name: 'jellyCharged',
}

export const SHARK_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('drop', 36, 4, ['#ffffff', '#bff4ff', '#6fd8f0'], [15, 60], { glow: 1.8, up: 85, drag: 0.5, gravity: 150, hold: 0.6 }),
    layer('mote', 12, 6, ['#e8fbff'], [20, 50], { glow: 1.4, drag: 3, hold: 0.3 }),
  ],
  lifetime: 1.6, scale: 1, sound: 'splash', name: 'shark',
}

export const JELLYFISH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('mote', 42, 3.2, ['#ff7ae0', '#b47cff', '#7af0ff'], [8, 45], { glow: 3, drag: 1.6, gravity: -14, hold: 0.35 }),
  ],
  lifetime: 2.2, scale: 1, flash: 4, flashColor: '#d58cff', sound: 'hiss', name: 'jellyfish',
}

export const FLYING_FISH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('drop', 24, 3.5, ['#ffffff', '#bff4ff'], [15, 50], { glow: 1.8, up: 60, drag: 0.5, gravity: 140, hold: 0.6 }),
    stuff('confetti', 12, 3.5, ['#d8e6f0', '#8fb6d0'], { glow: 1.5, up: 0, gravity: 40, hold: 0.5, speed: [30, 70] }),
  ],
  lifetime: 1.4, scale: 1, sound: 'splash', name: 'flyingFish',
}

/** Ocean's breaching whale crashing back (#793), ~3.7 km off: the Kraken's splash, a plume ~300 units high. */
export const WHALE_SPLASH_DEATH_STYLE: DeathStyle = { ...KRAKEN_SPLASH_DEATH_STYLE, scale: 10 }

/** The freed whale ramming the Kraken under the sea (#1486): a cloud of bubbles bursting out of the blow and rising. */
export const WHALE_RAM_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('mote', 60, 4, ['#ffffff', '#d8fbff', '#8ff0ff'], [20, 70], { glow: 1.6, up: 20, drag: 1.8, gravity: -40, hold: 0.4 }),
    layer('drop', 16, 3, ['#eafcff', '#9ff4ff'], [40, 90], { glow: 1.2, drag: 2.2, gravity: -20, hold: 0.2 }),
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
