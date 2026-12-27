/** Death styles only the mine world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm } from '@/effects/deathStyles'

const WYRM_BASALT = ['#2a2630', '#3a3340', '#4a3a34', '#24202a']
const WYRM_CRYSTAL = ['#5ff6ff', '#b07bff', '#d8f4ff', '#8fe9ff']

/** A Mine Wyrm back crystal shot out: cyan and violet shards in a burst of crystal light, off the view in half a second (#2854). */
export const WYRM_CRYSTAL_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: WYRM_CRYSTAL, glow: 2.5, speed: [40, 120], up: 50, drag: 0.6, gravity: 140, size: 6, spin: 6, hold: 0.6 }),
    layer({ shape: 'spark', count: 36, colors: WYRM_CRYSTAL, glow: 3.5, speed: [50, 160], up: 30, drag: 1.6, gravity: 60, size: 2.6, hold: 0.2 }),
  ],
  lifetime: 0.5, scale: 2.2, flash: 8, flashColor: '#8fe9ff', sound: 'crunch',
}

/** It bursting out of the rock, each dive and each strike's bite: basalt and grit thrown up in dust. */
export const WYRM_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer({ shape: 'chunk', count: 10, colors: WYRM_BASALT, speed: [30, 90], up: 70, drag: 0.4, gravity: 160, size: 9, spin: 4, hold: 0.75 }),
    layer({ shape: 'mote', count: 36, colors: ['#6a5f66', '#7d7076', '#544a50'], glow: 0.6, speed: [10, 55], up: 20, drag: 1.8, gravity: -4, size: 10, hold: 0.5 }),
  ],
  lifetime: 2.2, scale: 4.5, sound: 'crunch',
}

/** It winding round the rails: the same dust, gone before the car rides through it (#2784: its lumps blacked out a corner of the view) and before it hides his face (#2854). */
export const WYRM_COIL_DUST_DEATH_STYLE: DeathStyle = { ...WYRM_DUST_DEATH_STYLE, lifetime: 0.5 }

/** A falling rock shot: it bursts into basalt and grit, gone before the car reaches it too. */
export const WYRM_ROCK_DEATH_STYLE: DeathStyle = { ...WYRM_DUST_DEATH_STYLE, lifetime: 0.5, scale: 1.6 }

/** The mine's Showstopper: a ring of lamplight opening through the dark, crystals standing out round it. */
const ring = (r: number, count: number): BlastForm => (p, _, v) => polar(v, r, (p / count) * 2 * Math.PI)
export const showstopper: DeathLayer[] = [
  figure('spark', ['#ffb84a', '#ffd98a'], 5, ring(0.7, 48)),
  figure('feather', ['#4ae8d0', '#b07aff', '#7ab8ff'], 14, ring(0.92, 24), { count: 24 }),
]
