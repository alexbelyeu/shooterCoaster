/** Death styles only the city world uses: here, not in `deathStyles.ts`, they load in its world chunk, not the shared JS (#1712). */
import { type DeathStyle, layer, figure, polar, type DeathLayer, type BlastForm, stuff, GLINTS } from '@/effects/deathStyles'
import { REPAIR_BODY, REPAIR_GLOW } from '@/entities/enemies/enemyPalette'

/** A short-out: cyan sparks, a magenta spit off its tail light and dark gunmetal chunks falling. */
export const HOVER_DRONE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('spark', 34, 2.2, ['#2ee8ff', '#9af4ff', '#ffffff'], [50, 160], { glow: 4, up: 20, drag: 2.4, gravity: 50, hold: 0.1 }),
    layer('chunk', 9, 5, ['#2a2e3a', '#3c4354', '#1a1d26'], [30, 85], { up: 40, drag: 0.6, gravity: 160, spin: 9, hold: 0.7 }),
    GLINTS(['#ff2fb0']),
  ],
  lifetime: 1.5, scale: 1, flash: 6, flashColor: '#2ee8ff', sound: 'snap', name: 'hoverDrone',
}

/** A sign shatter (#963): magenta shards of its lit face and dark frame chunks falling. */
export const BILLBOARD_BOT_DEATH_STYLE: DeathStyle = {
  layers: [
    stuff('confetti', 22, 4.5, ['#ff2fb0', '#ff7ad2', '#ffd0ef'], { glow: 2.4, up: 30, drag: 2, gravity: 120, hold: 0.5, speed: [50, 140] }),
    layer('chunk', 8, 5.5, ['#2a2e3a', '#3c4354', '#14161e'], [25, 70], { up: 30, drag: 0.6, gravity: 170, spin: 8, hold: 0.7 }),
  ],
  lifetime: 1.6, scale: 1, flash: 6, flashColor: '#ff2fb0', sound: 'shatter', name: 'billboardBot',
}

/** A repair drone shorting out (#1613): orange sparks and dark chunks falling (`RepairDrone.tsx` adds its welder's spit). */
export const REPAIR_DRONE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('spark', 30, 2.1, [REPAIR_GLOW, '#ffc27a', '#ffffff'], [50, 150], { glow: 4, up: 20, drag: 2.4, gravity: 50, hold: 0.1 }),
    layer('chunk', 7, 4.5, [REPAIR_BODY, '#3c4354', '#1a1d26'], [30, 85], { up: 40, drag: 0.6, gravity: 160, spin: 9, hold: 0.7 }),
  ],
  lifetime: 1.5, scale: 1, flash: 6, flashColor: REPAIR_GLOW, sound: 'snap', name: 'repairDrone',
}

/** A shot-out Helicopter part: the hover drone's spray of cyan sparks and gunmetal chunks, at the boss's size. */
export const HELI_PART_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('spark', 34, 2.2, ['#2ee8ff', '#9af4ff', '#ffffff'], [50, 160], { glow: 4, up: 20, drag: 2.4, gravity: 50, hold: 0.1 }),
    layer('chunk', 10, 5, ['#262b38', '#3c4354', '#1a1d26'], [30, 85], { up: 40, drag: 0.6, gravity: 160, spin: 9, hold: 0.7 }),
    layer('spark', 10, 1.8, ['#ff2fb0', '#ffb020'], [40, 110], { glow: 3, drag: 3 }),
  ],
  lifetime: 1.6, scale: 2.4, flash: 6, flashColor: '#2ee8ff', sound: 'snap',
}

/** The Helicopter's smoke trail once it has lost a part: a dark puff off its tail every `LIMP.smokeEvery` s, rising. */
export const HELI_SMOKE_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('mote', 22, 9, ['#2a2c33', '#3a3d46', '#4a4e58'], [5, 30], { glow: 0.6, drag: 2, gravity: -12, hold: 0.5 }),
    layer('spark', 6, 1.6, ['#ffb020', '#ff6a10'], [20, 70], { glow: 3, drag: 3 }),
  ],
  lifetime: 1.2, scale: 2.5, sound: 'snap',
}

/** The Helicopter hitting the street: a fountain of sparks and the last of its chunks. */
export const HELI_CRASH_DEATH_STYLE: DeathStyle = {
  layers: [
    layer('spark', 40, 2.6, ['#ffb020', '#ffffff', '#2ee8ff', '#ff2fb0'], [60, 200], { glow: 4, up: 140, drag: 1.4, gravity: 220, hold: 0.2 }),
    layer('chunk', 12, 6, ['#262b38', '#3c4354', '#1a1d26'], [40, 110], { up: 90, drag: 0.6, gravity: 200, spin: 9, hold: 0.7 }),
  ],
  lifetime: 1.8, scale: 3, flash: 8, flashColor: '#ffb020', sound: 'crunch',
}

/** The city's Showstopper: an electric pulse, forked bolts jagging out of it in cyan and magenta. */
const bolt = (z: number): BlastForm => (p, _, v) => {
  const j = (p / 8) | 0
  v.z = z
  return polar(v, (j + 0.5) / 6, (p % 8) * 0.785 + 0.3, j % 2 ? 0.75 : -0.75)
}
export const showstopper: DeathLayer[] = [
  figure('feather', ['#ff2fb0'], 14, bolt(0)),
  figure('feather', ['#2ee8ff', '#9af4ff'], 9, bolt(0.1)),
]
