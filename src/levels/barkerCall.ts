/**
 * The Barker's Call (#1367, level 1's special mechanic, `docs/levels/level1.md`): every few seconds the showman names a
 * balloon colour and balloons of that colour pay double. Pure: the call schedule over level time, seeded from the run's
 * seed (a Daily is the same call for everyone), a balloon's colour from its id, and the points a kill scores. The
 * balloon's draw (`Balloon.tsx`), its score and the board (`ui/hud/BarkerBoard.tsx`) all read these, so they agree.
 */
import type { EnemyWave, LevelConfig } from '@/types/level'
import { BALLOON_COLOR_NAMES } from '@/entities/enemies/enemyPalette'
import { BOSS_SPECS } from '@/entities/bosses/bossSpecs'
import { createRng, hashString } from '@/utils/rng'
import { SCORE_VALUES } from './scoring'

export const BARKER_CALL = {
  /** Level seconds of the first call. */
  firstAt: 3,
  /** Seconds between calls. */
  every: 6,
  /** Seconds before a call that the board turns to it ("Blues next!"), while the old call still pays. */
  tellSeconds: 1,
  /** A called balloon's base points multiplier, before the combo. */
  multiplier: 2,
} as const

/** The colours a call can name: every balloon's colour. One balloon in this many is the called colour. */
export const CALL_COLOURS = BALLOON_COLOR_NAMES.length

export interface BarkerCall {
  /** Index into the balloon colours (`BALLOON_COLORS`, `BALLOON_COLOR_NAMES`). */
  colour: number
  /** Level seconds it pays from, and until (exclusive). */
  from: number
  to: number
}

/** Level seconds the calls stop at: the boss's tell (the Golden Blimp's balloons are gold, never called), else the run's end. */
export function barkerCallsEnd(level: Pick<LevelConfig, 'boss'>, runSeconds: number): number {
  return level.boss ? level.boss.at - BOSS_SPECS[level.boss.type].tell.seconds : runSeconds
}

let cached: { seed: number; until: number; calls: readonly BarkerCall[] } | null = null

/** The run's calls, a new one every `BARKER_CALL.every` s from `firstAt` until `until`, never the same colour twice running. */
export function barkerSchedule(seed: number, until: number): readonly BarkerCall[] {
  if (cached && cached.seed === seed && cached.until === until) return cached.calls
  const rng = createRng(seed ^ hashString('barker-call'))
  const calls: BarkerCall[] = []
  let colour = -1
  for (let from = BARKER_CALL.firstAt; from < until; from += BARKER_CALL.every) {
    // Any colour but the last: a step of 1..n-1 round the wheel.
    colour = colour < 0 ? Math.floor(rng() * CALL_COLOURS) : (colour + 1 + Math.floor(rng() * (CALL_COLOURS - 1))) % CALL_COLOURS
    calls.push({ colour, from, to: Math.min(until, from + BARKER_CALL.every) })
  }
  cached = { seed, until, calls }
  return calls
}

/** The index of the call paying at level time `t`, or -1 (before the first, after the last). */
export function callIndexAt(calls: readonly BarkerCall[], t: number): number {
  for (let i = 0; i < calls.length; i++) if (t >= calls[i].from && t < calls[i].to) return i
  return -1
}

/** What the board shows at `t`: the call paying now, and the next one during its tell. */
export interface BoardState {
  now: BarkerCall | null
  /** Set in the `tellSeconds` before the next call: the board turns to it. */
  next: BarkerCall | null
  /** Which call this is (0 the first), -1 with none. */
  index: number
}

export function boardAt(calls: readonly BarkerCall[], t: number): BoardState {
  const index = callIndexAt(calls, t)
  const now = index < 0 ? null : calls[index]
  const upcoming = index < 0 ? (t < BARKER_CALL.firstAt ? calls[0] : undefined) : calls[index + 1]
  const next = upcoming && upcoming.from - t <= BARKER_CALL.tellSeconds ? upcoming : null
  return { now, next, index }
}

/**
 * A balloon's colour from its id: the spawner numbers enemies in wave order (`enemy-<n>`), so colours run round the
 * wheel through each wave and any five balloons of one wave are five colours: the called one is a fifth of every wave.
 */
export function balloonColour(id: string): number {
  const m = /(\d+)$/.exec(id)
  return (m ? Number(m[1]) : hashString(id)) % CALL_COLOURS
}

/** A balloon's base points at level time `t`: doubled while its colour is called. */
export function balloonPoints(calls: readonly BarkerCall[], colour: number, t: number): number {
  const i = callIndexAt(calls, t)
  return i >= 0 && calls[i].colour === colour ? SCORE_VALUES.balloon * BARKER_CALL.multiplier : SCORE_VALUES.balloon
}

/**
 * What the call adds to `maxScore`: the called share of the balloons' base (one in `CALL_COLOURS`), paid once more. A
 * rider who follows the call earns it; one who shoots whatever is nearest earns a fifth of it.
 */
export function barkerCallBonus(waves: readonly EnemyWave[]): number {
  const balloons = waves.reduce((n, w) => n + (w.type === 'balloon' ? w.count : 0), 0)
  return (balloons * SCORE_VALUES.balloon * (BARKER_CALL.multiplier - 1)) / CALL_COLOURS
}

/** The showman's line for a call: the first sells the game, the rest just name the colour. */
export function callLine(colour: number, index: number): string {
  const name = `${BALLOON_COLOR_NAMES[colour]}s`
  return index <= 0 ? `${name} pay double!` : `${name} now!`
}

/** The board during a tell. */
export function tellLine(colour: number): string {
  return `${BALLOON_COLOR_NAMES[colour]}s next!`
}

/** A level's calls for the run seeded `seed`, or null on a level the barker doesn't call. */
export function levelCalls(level: Pick<LevelConfig, 'barkerCall' | 'boss'> | undefined, seed: number, runSeconds: number): readonly BarkerCall[] | null {
  return level?.barkerCall ? barkerSchedule(seed, barkerCallsEnd(level, runSeconds)) : null
}
