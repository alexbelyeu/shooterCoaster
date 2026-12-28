/** Death styles only the sky world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, stuff, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** A shot-out Kite Fortress lantern or core: it shatters in cyan-white sparks and tears scraps off its sails. */
export const ROC_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('spark', 26, 2.4, ['#dff8ff', '#7fe0ff', '#ffffff'], [60, 180], { glow: 4, up: 20, drag: 2.4, gravity: 40, hold: 0.1 }),
    stuff('feather', 16, 12, ['#d8262c', '#a81c22', '#f6ead0'], { glow: 1 }),
  ],
  lifetime: 1.8, scale: 2.4, flash: 6, flashColor: '#dff8ff', sound: 'shatter',
}

/** A shot ball lightning: it bursts in a crackle of sparks. */
export const ROC_BOLT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('spark', 30, 2, ['#dff8ff', '#7fe0ff', '#ffffff'], [50, 160], { glow: 4, drag: 2.8, hold: 0.05 }),
  ],
  lifetime: 1, scale: 1.6, flash: 6, flashColor: '#bfefff', sound: 'snap',
}

/** The Kite Fortress's defeat: a thunderclap off its central cell, its sails torn to scraps and sparks flying. */
export const ROC_THUNDER_DEATH_STYLE: DeathStyle = {
  layers: [
    stuff('feather', 26, 16, ['#d8262c', '#a81c22', '#f6ead0', '#1d2850'], { glow: 1, up: 40, speed: [40, 140] }),
    layer('spark', 22, 2.8, ['#ffffff', '#dff8ff', '#ffc23a'], [80, 240], { glow: 4, drag: 2, hold: 0.1 }),
  ],
  lifetime: 2.4, scale: 3.2, flash: 10, flashColor: '#eaf8ff', sound: 'crunch',
}

/** The Kite Fortress falling into the cloud sea: a puff of cloud where it goes under. */
export const ROC_CLOUD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('mote', 30, 12, ['#fff0e2', '#f3c9b4', '#b9b4d6'], [15, 70], { glow: 0.9, up: 40, drag: 2, gravity: -6, hold: 0.5 }),
    layer('spark', 10, 2, ['#dff8ff', '#ffffff'], [30, 90], { glow: 3, drag: 3 }),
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
