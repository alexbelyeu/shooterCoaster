/** Death styles only the desert world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm, stuff } from '@/effects/deathStyles'

export const CROW_DEATH_STYLE: DeathStyle = {
  layers: [
    stuff('feather', 30, 7, ['#15151c', '#272a3a', '#3c3446'], { glow: 1, up: 10, gravity: 14, speed: [25, 80] }),
    layer('mote', 8, 2.5, ['#8a8590'], [10, 40], { glow: 1, drag: 3, gravity: -4, hold: 0.1 }),
  ],
  lifetime: 2, scale: 1, sound: 'flutter', name: 'crow',
}

export const SCORPION_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('chunk', 8, 4, ['#3a2416', '#7a4a22', '#c08a3a'], [30, 80], { up: 45, drag: 0.6, gravity: 160, spin: 10, hold: 0.7 }),
    layer('dust', 8, 6, ['#e2c58f', '#c9a46a'], [8, 35], { up: 12, drag: 2, gravity: -3, spin: 1, hold: 0.3 }),
    layer('drop', 14, 0.8, ['#d4ae74', '#c9a46a'], [15, 50], { up: 40, drag: 1, gravity: 140, hold: 0.5 }),
  ],
  lifetime: 1.6, scale: 1, lift: 4, flash: 2, flashColor: '#ffc070', sound: 'crunch', name: 'scorpion',
}

/** The Giant Scorpion's broken claws and tail segments: plum-black chitin and amber joint shards in a puff of sand. */
export const SCORPION_SHARD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('chunk', 10, 6, ['#2a1626', '#3a1622', '#e0701e'], [30, 85], { up: 50, drag: 0.6, gravity: 160, spin: 9, hold: 0.7 }),
    layer('mote', 30, 5, ['#e2c58f', '#c9a46a', '#f0d9a8'], [10, 60], { glow: 1.2, up: 12, drag: 2.4, gravity: -3, hold: 0.2 }),
    layer('spark', 10, 1.6, ['#ffb347'], [60, 140], { glow: 3, drag: 3 }),
  ],
  lifetime: 1.7, scale: 2.2, flash: 3, flashColor: '#ffb060', sound: 'crunch',
}

const SAND = ['#e2c58f', '#d4ae74', '#c9a46a']

/** Sand thrown up where the scorpion bursts out, stabs or goes under: soft dust puffs, grains pouring back down and a few clods, no flash. */
export const SAND_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('dust', 14, 9, SAND, [10, 45], { up: 30, drag: 1.8, gravity: 4, spin: 1.2, hold: 0.35 }),
    layer('drop', 24, 1.1, SAND, [20, 60], { up: 70, drag: 0.9, gravity: 150, hold: 0.5 }),
    layer('chunk', 5, 3.5, ['#c9a46a', '#a98058'], [25, 70], { up: 80, drag: 0.5, gravity: 170, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.9, scale: 3, sound: 'crunch',
}

/** The dune slip's front (`DuneSlip.tsx`): dust billows and falling grains at the slide's scale, no clods (#2006). */
export const DUNE_SLIDE_DUST_STYLE: DeathStyle = {
  layers: [
    layer('dust', 16, 10, SAND, [6, 26], { up: 12, drag: 1.4, gravity: -3, spin: 0.8, hold: 0.4 }),
    layer('drop', 30, 0.8, SAND, [10, 40], { up: 45, drag: 0.8, gravity: 110, hold: 0.5 }),
  ],
  lifetime: 2.2, scale: 8, sound: 'crunch',
}

/** The desert's Showstopper: a dust devil, a funnel of sand turning on its foot. */
const funnel: BlastForm = (p, jitter, v) => {
  const s = (p % 16) / 15
  polar(v, 0.06 + 0.5 * s * s, jitter() * 7)
  v.z = v.y
  v.y = s * 2 - 1
  return 1.3
}
const TURN = { swirl: 8 }
const DEVIL = ['#a9743a', '#8a5a2c']
/** Paler than the tomb's walls. */
const BLOWN = ['#ecc88a', '#d8a65c']
export const showstopper: DeathLayer[] = [
  figure('dust', DEVIL, 32, funnel, TURN),
  figure('dust', BLOWN, 24, funnel, TURN),
  figure('feather', BLOWN, 8, funnel, TURN),
]
