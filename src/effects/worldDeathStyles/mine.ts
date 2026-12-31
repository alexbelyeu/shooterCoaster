/** Death styles only the mine world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm, stuff, GLINTS } from '@/effects/deathStyles'

/** A bat burst (#1184): red embers from its eyes and wing bones, dark wing scraps fluttering down. */
export const BAT_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('spark', 16, 2.4, ['#ff2a2a', '#ff6a4a', '#ffb0a0'], [60, 150], { glow: 2.2, up: 20, drag: 2.4, gravity: 40, hold: 0.4 }),
    stuff('confetti', 14, 6, ['#2c1430', '#4a2244'], { glow: 0, up: 15, gravity: 40, speed: [25, 80] }),
  ],
  lifetime: 1.6, scale: 1, flash: 4, flashColor: '#ff3a2a', sound: 'flutter', name: 'bat',
}

/** A ghost lantern snuffed out (#1338): its cold green flame rising away as a wisp, glass shards and dark iron falling. */
export const GHOST_LANTERN_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('mote', 18, 5, ['#7dffb0', '#b8ffd8', '#4fc888'], [10, 45], { glow: 2, up: 25, drag: 2, gravity: -45, hold: 0.4 }),
    GLINTS(['#7dffb0', '#e0fff0']),
    layer('chunk', 7, 4.5, ['#2a2e2c', '#3c4440', '#9fe8c0'], [25, 70], { up: 20, drag: 0.6, gravity: 160, spin: 8, hold: 0.6 }),
  ],
  lifetime: 1.8, scale: 1, flash: 4, flashColor: '#7dffb0', sound: 'hiss', name: 'ghostLantern',
}

/** A skeleton miner shot (#1339): its bones scatter, rib and skull chunks tumbling down, rock dust off the cart, a
 * spark or two off the headlamp (its flame lifts out as a ghost lantern, `SkeletonMiner.tsx`). */
export const SKELETON_MINER_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('chunk', 8, 4.5, ['#e8e0cc', '#d8ccb0', '#f4eee0'], [40, 110], { up: 45, drag: 0.5, gravity: 170, spin: 10, hold: 0.8 }),
    layer('chunk', 4, 5, ['#4a3a2c', '#2a2624'], [30, 80], { up: 35, drag: 0.6, gravity: 170, spin: 7, hold: 0.6 }),
    layer('mote', 12, 7, ['#8a7a6a', '#5a4a40'], [15, 45], { glow: 0, up: 10, drag: 2.5, gravity: -10, hold: 0.5 }),
    GLINTS(['#ffd84a', '#fff0b0']),
  ],
  lifetime: 1.8, scale: 1, flash: 3, flashColor: '#ffd84a', sound: 'crunch', name: 'skeletonMiner',
}

const WYRM_BASALT = ['#2a2630', '#3a3340', '#4a3a34', '#24202a']
const WYRM_CRYSTAL = ['#5ff6ff', '#b07bff', '#d8f4ff', '#8fe9ff']

/** A Mine Wyrm back crystal shot out: cyan and violet shards in a burst of crystal light, off the view in half a second (#2854). */
export const WYRM_CRYSTAL_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('chunk', 10, 6, WYRM_CRYSTAL, [40, 120], { glow: 2.5, up: 50, drag: 0.6, gravity: 140, spin: 6, hold: 0.6 }),
    layer('spark', 36, 2.6, WYRM_CRYSTAL, [50, 160], { glow: 3.5, up: 30, drag: 1.6, gravity: 60, hold: 0.2 }),
  ],
  lifetime: 0.5, scale: 2.2, flash: 8, flashColor: '#8fe9ff', sound: 'crunch',
}

/** It bursting out of the rock, each dive and each strike's bite: basalt and grit thrown up in dust. */
export const WYRM_DUST_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('chunk', 10, 9, WYRM_BASALT, [30, 90], { up: 70, drag: 0.4, gravity: 160, spin: 4, hold: 0.75 }),
    layer('mote', 36, 10, ['#6a5f66', '#7d7076', '#544a50'], [10, 55], { glow: 0.6, up: 20, drag: 1.8, gravity: -4, hold: 0.5 }),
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
