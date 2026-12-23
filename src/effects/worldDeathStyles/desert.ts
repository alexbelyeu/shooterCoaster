/** Death styles only the desert world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

/** The Giant Scorpion's broken claws and tail segments: plum-black chitin and amber joint shards in a puff of sand. */
export const SCORPION_SHARD_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: ['#2a1626', '#3a1622', '#e0701e'], speed: [30, 85], up: 50, drag: 0.6, gravity: 160, size: 6, spin: 9, hold: 0.7 }),
    layer({ shape: 'mote', count: 30, colors: ['#e2c58f', '#c9a46a', '#f0d9a8'], glow: 1.2, speed: [10, 60], up: 12, drag: 2.4, gravity: -3, size: 5, hold: 0.2 }),
    layer({ shape: 'spark', count: 10, colors: ['#ffb347'], glow: 3, speed: [60, 140], drag: 3, size: 1.6 }),
  ],
  lifetime: 1.7, scale: 2.2, flash: 3, flashColor: '#ffb060', sound: 'crunch',
}

const SAND = ['#e2c58f', '#d4ae74', '#c9a46a']

/** Sand thrown up where the scorpion bursts out, stabs or goes under: soft dust puffs, grains pouring back down and a few clods, no flash. */
export const SAND_BURST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'dust', count: 14, colors: SAND, speed: [10, 45], up: 30, drag: 1.8, gravity: 4, size: 9, spin: 1.2, hold: 0.35 }),
    layer({ shape: 'drop', count: 24, colors: SAND, speed: [20, 60], up: 70, drag: 0.9, gravity: 150, size: 1.1, hold: 0.5 }),
    layer({ shape: 'chunk', count: 5, colors: ['#c9a46a', '#a98058'], speed: [25, 70], up: 80, drag: 0.5, gravity: 170, size: 3.5, spin: 5, hold: 0.7 }),
  ],
  lifetime: 1.9, scale: 3, sound: 'crunch',
}

/** The dune slip's front (`DuneSlip.tsx`): dust billows and falling grains at the slide's scale, no clods (#2006). */
export const DUNE_SLIDE_DUST_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'dust', count: 16, colors: SAND, speed: [6, 26], up: 12, drag: 1.4, gravity: -3, size: 10, spin: 0.8, hold: 0.4 }),
    layer({ shape: 'drop', count: 30, colors: SAND, speed: [10, 40], up: 45, drag: 0.8, gravity: 110, size: 0.8, hold: 0.5 }),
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
