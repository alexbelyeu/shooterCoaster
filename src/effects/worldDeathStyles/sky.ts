/** Death styles only the sky world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer } from '@/effects/deathStyles'

/** A shot-out Storm Roc gem: it shatters in cyan-white sparks and sheds indigo feathers. */
export const ROC_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 26, colors: ['#dff8ff', '#7fe0ff', '#ffffff'], glow: 4, speed: [60, 180], up: 20, drag: 2.4, gravity: 40, size: 2.4, hold: 0.1 }),
    layer({ shape: 'feather', count: 16, colors: ['#2a2a5a', '#3d3d7c', '#f6e7b0'], glow: 1, speed: [25, 80], up: 20, drag: 3, gravity: 14, size: 12, spin: 7, hold: 0.6 }),
  ],
  lifetime: 1.8, scale: 2.4, lift: 0, flash: 6, flashColor: '#dff8ff', sound: 'shatter',
}

/** A shot ball lightning: it bursts in a crackle of sparks. */
export const ROC_BOLT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 30, colors: ['#dff8ff', '#7fe0ff', '#ffffff'], glow: 4, speed: [50, 160], drag: 2.8, size: 2, hold: 0.05 }),
  ],
  lifetime: 1, scale: 1.6, lift: 0, flash: 6, flashColor: '#bfefff', sound: 'snap',
}

/** The Storm Roc's defeat: a thunderclap off its body, its feathers and sparks flying. */
export const ROC_THUNDER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'feather', count: 26, colors: ['#2a2a5a', '#1c1c40', '#3d3d7c', '#f6e7b0'], glow: 1, speed: [40, 140], up: 40, drag: 2.6, gravity: 18, size: 16, spin: 7, hold: 0.7 }),
    layer({ shape: 'spark', count: 22, colors: ['#ffffff', '#dff8ff', '#e8b23a'], glow: 4, speed: [80, 240], drag: 2, size: 2.8, hold: 0.1 }),
  ],
  lifetime: 2.4, scale: 3.2, lift: 0, flash: 10, flashColor: '#eaf8ff', sound: 'crunch',
}

/** The Storm Roc falling through the cloud sea: a puff of cloud where it goes under. */
export const ROC_CLOUD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 30, colors: ['#fff0e2', '#f3c9b4', '#b9b4d6'], glow: 0.9, speed: [15, 70], up: 40, drag: 2, gravity: -6, size: 12, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#dff8ff', '#ffffff'], glow: 3, speed: [30, 90], drag: 3, size: 2 }),
  ],
  lifetime: 2, scale: 3.5, lift: 0, flash: 4, flashColor: '#dff8ff', sound: 'flutter',
}
