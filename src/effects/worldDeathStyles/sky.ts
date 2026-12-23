/** Death styles only the sky world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** A shot-out Kite Fortress lantern or core: it shatters in cyan-white sparks and tears scraps off its sails. */
export const ROC_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 26, colors: ['#dff8ff', '#7fe0ff', '#ffffff'], glow: 4, speed: [60, 180], up: 20, drag: 2.4, gravity: 40, size: 2.4, hold: 0.1 }),
    layer({ shape: 'feather', count: 16, colors: ['#d8262c', '#a81c22', '#f6ead0'], glow: 1, speed: [25, 80], up: 20, drag: 3, gravity: 14, size: 12, spin: 7, hold: 0.6 }),
  ],
  lifetime: 1.8, scale: 2.4, flash: 6, flashColor: '#dff8ff', sound: 'shatter',
}

/** A shot ball lightning: it bursts in a crackle of sparks. */
export const ROC_BOLT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'spark', count: 30, colors: ['#dff8ff', '#7fe0ff', '#ffffff'], glow: 4, speed: [50, 160], drag: 2.8, size: 2, hold: 0.05 }),
  ],
  lifetime: 1, scale: 1.6, flash: 6, flashColor: '#bfefff', sound: 'snap',
}

/** The Kite Fortress's defeat: a thunderclap off its central cell, its sails torn to scraps and sparks flying. */
export const ROC_THUNDER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'feather', count: 26, colors: ['#d8262c', '#a81c22', '#f6ead0', '#1d2850'], glow: 1, speed: [40, 140], up: 40, drag: 2.6, gravity: 18, size: 16, spin: 7, hold: 0.7 }),
    layer({ shape: 'spark', count: 22, colors: ['#ffffff', '#dff8ff', '#ffc23a'], glow: 4, speed: [80, 240], drag: 2, size: 2.8, hold: 0.1 }),
  ],
  lifetime: 2.4, scale: 3.2, flash: 10, flashColor: '#eaf8ff', sound: 'crunch',
}

/** The Kite Fortress falling into the cloud sea: a puff of cloud where it goes under. */
export const ROC_CLOUD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'mote', count: 30, colors: ['#fff0e2', '#f3c9b4', '#b9b4d6'], glow: 0.9, speed: [15, 70], up: 40, drag: 2, gravity: -6, size: 12, hold: 0.5 }),
    layer({ shape: 'spark', count: 10, colors: ['#dff8ff', '#ffffff'], glow: 3, speed: [30, 90], drag: 3, size: 2 }),
  ],
  lifetime: 2, scale: 3.5, flash: 4, flashColor: '#dff8ff', sound: 'flutter',
}

/** Sky Harbour's Showstopper: a swarm of kites on the wind, a tail streaming from each; `tail` strings its bows. */
const kites = (tail: number): BlastForm => (p, _, v) => {
  const kite = p % 8
  const bow = tail * ((p >> 3) + 2)
  polar(v, Math.sqrt((kite + 0.5) / 8), kite * 2.4)
  v.x -= bow * 0.06
  v.y -= bow * 0.08
  return Math.PI / 4 + bow
}
const KITES = ['#ff4a3a', '#ffc21a', '#2f9fff', '#b04aff']
export const showstopper: DeathLayer[] = [
  figure('spark', KITES, 16, kites(0), { count: 8, up: 30 }),
  figure('confetti', KITES, 5, kites(1), { up: 30 }),
]
