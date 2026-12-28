/**
 * One run's tally in the spawner (#2971): which waves have come, who is gone, who joined and what a release event let out.
 * Pure: no React, three.js or DOM. Its per-frame reads are in `spawnRun.hot.ts`.
 */
import type { EnemyType, EnemyWave } from '@/types/level'
import type { Route } from '@/track/mechanics'
import { unjoinedIds, type EnemyJoinEvent } from './joinEnemy'
import { releasedEntry, type WaveRelease } from './waveRelease'
import { newWaveProgress, onRoute, type WaveProgress } from './waveSchedule'
import type { Placed } from './wavePlacement'

export interface SpawnRun {
  waves: WaveProgress
  /** Waves whose tell went out: a route wave's stays quiet while the switch is open. */
  told: Set<number>
  /** Level time of the last wave tick, for the e2e probe. */
  lastTick: number | null
  /** The latest of each `releasedBy` event heard this run. */
  released: Map<string, WaveRelease>
  /** Counted enemies shot. */
  killed: Set<string>
  /** Counted enemies gone unshot (`onEscape`): misses. */
  escaped: number
  /** Golden balloons popped or floated off: outside the kill tally, but one still up is something left to shoot. */
  goneGolden: Set<string>
  bossBeaten: boolean
  /** `run:cleared` went out this run (#961). */
  cleared: boolean
  /** Level time of the next boss-win check (`clearCheckDue`). */
  nextClearCheck: number
  /** Level time of the next look for enemies gone out of reach (`leaveCheckDue`), and those found: they slip away. */
  nextLeaveCheck: number
  leaving: Set<string>
  /** Enemies in the count beyond the waves every run meets: a hard-route wave's, and those out of another enemy. */
  joined: number
  joinedTypes: Map<string, EnemyType>
  /** Enemies the spawner itself mounted mid-run (`joinEnemy`): numbers their ids apart from split-off targets'. */
  mounted: number
}

export function newSpawnRun(waveCount: number): SpawnRun {
  return {
    waves: newWaveProgress(waveCount), told: new Set(), lastTick: null, released: new Map(), killed: new Set(), escaped: 0, goneGolden: new Set(),
    bossBeaten: false, cleared: false, nextClearCheck: 0, nextLeaveCheck: 0, leaving: new Set(), joined: 0, joinedTypes: new Map(), mounted: 0,
  }
}

/** Counts a join into the run and gives the new ids: one for an enemy to mount, a split's not yet counted. */
export function countJoin(run: SpawnRun, join: EnemyJoinEvent): string[] {
  const ids = join.kind === 'split' ? unjoinedIds(run.joinedTypes, join.ids) : [`joined-${run.mounted++}`]
  for (const id of ids) run.joinedTypes.set(id, join.type)
  run.joined += ids.length
  return ids
}

/** The events that let a level's `releasedBy` waves out, each once. */
export function releaseEventsOf(waves: readonly EnemyWave[]): string[] {
  return [...new Set(waves.flatMap((w) => (w.releasedBy ? [w.releasedBy] : [])))]
}

/**
 * Whether a due wave comes now. A hard-route wave (#720) comes only on that route: it waits while the switch can still be
 * shot, and is off for the run once the car is past the sign (`signT`). A wave `releasedBy` an event waits until it is heard.
 */
export function waveArrival(run: SpawnRun, wave: Pick<EnemyWave, 'route' | 'releasedBy'>, route: Route, t: number, signT: number | undefined): 'now' | 'wait' | 'off' {
  if (!onRoute(wave, route)) return t - Math.floor(t) >= signT! ? 'off' : 'wait'
  return wave.releasedBy && !run.released.has(wave.releasedBy) ? 'wait' : 'now'
}

/** A placed member of `wave`, flying in from where its release event said (level 5's Eruption from the plug's hole, #1379). */
export function fromRelease<P extends Placed>(run: SpawnRun, wave: Pick<EnemyWave, 'releasedBy'>, placed: P): P {
  const release = wave.releasedBy && run.released.get(wave.releasedBy)
  return release && placed.entry ? { ...placed, entry: releasedEntry(placed.entry, release) } : placed
}

/** The placed enemies still up: not shot, not slipping away. */
export function stillUp<P>(run: SpawnRun, placed: ReadonlyMap<string, P>): Map<string, P> {
  return new Map([...placed].filter(([id]) => !run.killed.has(id) && !run.leaving.has(id)))
}
