/** Death styles only the sky world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, stuff, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** A thundercloud burst (#1173): a puff of white vapour, yellow sparks crackling out of it and a few grey wisps. */
export const STORM_PUFF_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('mote', 26, 7, ['#ffffff', '#eef0f8', '#d8dbe8'], [15, 65], { glow: 1.15, up: 10, drag: 2.6, gravity: -4, hold: 0.5 }),
    layer('spark', 14, 1.6, ['#ffd23a', '#fff4b0'], [70, 140], { glow: 3, drag: 3.5 }),
    layer('mote', 6, 6, ['#5a5f7a', '#40435a'], [10, 40], { glow: 1, up: 6, drag: 2, gravity: -2, hold: 0.4 }),
  ],
  lifetime: 1.9, scale: 1.3, flash: 6, flashColor: '#ffe27a', sound: 'zap', name: 'stormPuff',
}

/** A sky manta shot down (#1344): it folds and drops into the clouds, a white puff where it was, teal and gold scraps falling
 * through the hole and its glowing wingtips sparking out. */
export const SKY_MANTA_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('mote', 22, 8, ['#ffffff', '#fff0e2', '#e8e2f0'], [15, 60], { glow: 1.15, up: 8, drag: 2.6, gravity: -3, hold: 0.5 }),
    layer('chunk', 8, 7, ['#14606a', '#1d7a84', '#f2d68a'], [15, 50], { up: 5, drag: 0.5, gravity: 200, spin: 5, hold: 0.8 }),
    layer('spark', 12, 1.8, ['#ffc93a', '#fff0b0'], [40, 110], { glow: 2.6, drag: 3, gravity: 60 }),
  ],
  lifetime: 2.2, scale: 1.4, flash: 4, flashColor: '#ffd77a', sound: 'flutter', name: 'skyManta',
}

/** A kite torn apart (#1172): red and yellow sail scraps fluttering down, the spars and the raider's coat falling. */
export const KITE_RAIDER_DEATH_STYLE: DeathStyle = {
  layers: [
    stuff('confetti', 26, 6, ['#d8262c', '#ffe08a', '#ff5a4a'], { glow: 1, gravity: 30, speed: [30, 100] }),
    layer('chunk', 7, 5, ['#3a2418', '#1d2850'], [25, 70], { up: 30, drag: 0.6, gravity: 150, spin: 8, hold: 0.7 }),
  ],
  lifetime: 2, scale: 1, sound: 'flutter', name: 'kiteRaider',
}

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
