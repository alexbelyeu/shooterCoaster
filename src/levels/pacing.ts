/** The pacing template every level is timed by (#452): a level declares its roster, this fills in the seconds. */
import type { BossType, EnemyWave } from '@/types/level'

export const RUN_SECONDS = 60

/** Boss at 2/3 of the run, a ~20 s fight that ends it; waves over the first 3/4, so the last is still about through the boss's tell. */
const BOSS_SHARE = 2 / 3
const WAVE_SPAN_SHARE = 3 / 4
const LAST_WAVE_SHARE = 0.55

export interface PacingTimes {
  bossAt: number
  waveSpan: number
  lastWaveBy: number
}

export function pacingTimes(runSeconds = RUN_SECONDS): PacingTimes {
  return {
    bossAt: Math.round(runSeconds * BOSS_SHARE),
    waveSpan: runSeconds * WAVE_SPAN_SHARE,
    lastWaveBy: Math.floor(runSeconds * LAST_WAVE_SHARE),
  }
}

/** `weight` (default 1): the wave's share of the wave span before the next one arrives. */
export type PacedWave = Omit<EnemyWave, 'spawnDelay'> & { weight?: number }

interface RosterWaves {
  waves: PacedWave[]
  /**
   * The boss's second, when the template's (2/3 of the run) leaves it too little of the ride in view: level 3's Kraken from
   * 38 s, so a fight of 12 s or more ends before the track dives under the sea at ~52 s (#1059). After the last wave.
   */
  bossAt?: number
  /**
   * The hard route's own wave (#720), outside the weighted waves: it arrives at level second `at`, timed to the junction's
   * branch (after its switch sign, before its merge), and only on a run that took it (`EnemyWave.route`).
   */
  branch?: Omit<EnemyWave, 'spawnDelay' | 'route'> & { at: number }
}

/** With a boss or, on a level without one, a `finale` wave that arrives in its place: never both. */
export type Roster = RosterWaves & ({ boss?: BossType; finale?: never } | { boss?: never; finale?: Omit<EnemyWave, 'spawnDelay'> })

export interface PacedLevel {
  enemies: EnemyWave[]
  boss?: { type: BossType; at: number }
}

/** Rosters are fixed data, so the tests and the dev server refuse a bad one and the shipped game leaves the checks out. `?.`: scripts bundle this without Vite. */
const CHECKED = import.meta.env?.DEV

/** Whole seconds: the spawner reads the stored timer, which changes once a second. */
export function paceLevel(roster: Roster, runSeconds = RUN_SECONDS): PacedLevel {
  const { waves, boss, finale, branch, waveSpan, lastWaveBy, bossAt } = { ...pacingTimes(runSeconds), ...roster }
  const total = waves.reduce((sum, { weight = 1 }) => sum + weight, 0)
  let before = 0
  const enemies: EnemyWave[] = waves.map(({ weight = 1, ...wave }) => {
    if (CHECKED && !(weight > 0)) throw new Error(`weight ${weight}: must be positive`)
    const spawnDelay = Math.round((waveSpan * before) / total)
    before += weight
    return { ...wave, spawnDelay }
  })
  const last = enemies.slice(-1)[0].spawnDelay!
  if (CHECKED && last > lastWaveBy) throw new Error(`last wave at ${last} s, after ${lastWaveBy} s`)
  if (CHECKED && (bossAt % 1 || bossAt <= last)) throw new Error(`boss at ${bossAt} s: a whole second after the last wave`)
  if (finale) enemies.push({ ...finale, spawnDelay: bossAt })
  if (branch) {
    const { at, ...wave } = branch
    if (CHECKED && (at % 1 || at <= 0 || at >= bossAt)) throw new Error(`branch at ${at} s: a whole second before ${bossAt} s`)
    // Last, so the waves every run meets keep their seeded slots.
    enemies.push({ ...wave, route: 'hard', spawnDelay: at })
  }
  return { enemies, boss: boss && { type: boss, at: bossAt } }
}
