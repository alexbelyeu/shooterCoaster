import type { EnemyWave } from '@/types/level'
import type { ArcTable } from '@/track/arcLength'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { RUN_SECONDS } from '@/levels/pacing'
import { riddenBetween } from '@/track/ridePhysics.hot'
import type { HardRoute } from '@/track/mechanics'
import { indexAtT } from '@/track/arcLength.hot'
import { waveWindows } from './waveSchedule'

/** What the ride does after a wave activates, from the level's ride profile (`track/ridePhysics.ts`). */
export interface RideAhead {
  /** Arc distance the rider covers while the wave flies in (`ENTRY_SECONDS_MAX`); 0 for a wave `inPlace`. */
  entry: number
  /** Live from GO: its members wait at their spots, with no fly-in, so the first shot has a target (#2297). */
  inPlace?: boolean
  /** Comes with the boss out, whose weak points the rider shoots besides it. */
  inFight?: boolean
  /** Arc distance the rider covers over the wave's window (until the next wave, the boss or the end of the run), less `RIDE_PACE_SLACK`. */
  window: number
  /** The level's structure scale: the rig looks `LOOK_AHEAD_UNITS` × this ahead. */
  trackScale: number
  /** Seconds of the wave's window (a swarm's groups arrive along it, `placeWallSwarm`); none, every group arrives at once. */
  seconds?: number
  /** Arc distance the rider is predicted to cover `t` seconds after the wave activates (its ride profile, no slack): where a group arriving then is seen from. */
  riddenAfter?: (t: number) => number
  /** Arc ahead where the wave's stretch ends, the trackside band's spread included (a hard-route wave's merge, #720). */
  until?: number
  /** The wave's own stretch (`EnemyWave.within`), which its trackside slots take instead of the window's. */
  within?: readonly [number, number]
}

/** A formation member flies in over `ENTRY_SECONDS`, the last of its group `ENTRY_STAGGER` later. */
export const ENTRY_SECONDS = 1.2
export const ENTRY_STAGGER = 0.6
/** The longest fly-in of an arriving enemy. */
export const ENTRY_SECONDS_MAX = ENTRY_SECONDS + ENTRY_STAGGER

/**
 * A run may ride less far than its profile (`rideProfile`: slow-mo and a capped hitch slow the ride, not the level
 * timer), so a wave spreads over this share of the arc its window predicts, and the rider still reaches its last.
 */
export const RIDE_PACE_SLACK = 0.85

/**
 * A wave every run meets that spreads along the ride over its window: not a hard-route wave (timed by its junction), a
 * tunnel wave (#1369, hung in its tube), a loop wave (#2557, hung round its loop), a roost (#1610, hung under the drift's sets) or a row hung on the look (#2416).
 */
export function spreadsAlongRide(w: Pick<EnemyWave, 'route' | 'tunnel' | 'loop' | 'roost' | 'formationOrigin'>): boolean {
  return !w.route && !w.tunnel && !w.loop && !w.roost && !w.formationOrigin?.onLook
}

/**
 * Each wave's `RideAhead`: the ride a run takes from GO, over the wave's fly-in (none for a wave live from GO) and its window (`waveWindows` of the waves
 * every run meets: a hard-route wave never cuts another's window short). A hard-route wave's window is where it arrives
 * to its junction's merge, known only then (`rideToMerge`). A tunnel or roost wave hangs where it is
 * (`spreadsAlongRide`), so it takes no window and cuts none short either.
 */
export function rideAheadOfWaves(
  table: ArcTable,
  speeds: RideSpeeds,
  waves: readonly Pick<EnemyWave, 'spawnDelay' | 'route' | 'tunnel' | 'loop' | 'roost' | 'formationOrigin' | 'within'>[],
  bossAt: number | undefined,
  trackScale: number,
): RideAhead[] {
  const profile = rideProfile(table, speeds, RUN_SECONDS)
  const windows = waveWindows(waves.filter(spreadsAlongRide).map((w) => w.spawnDelay ?? 0), bossAt, RUN_SECONDS)
  let everyRun = 0
  return waves.map((wave) => {
    const [from, to] = spreadsAlongRide(wave) ? windows[everyRun++] : [wave.spawnDelay ?? 0, wave.spawnDelay ?? 0]
    const inPlace = from === 0
    return {
      entry: inPlace ? 0 : riddenBetween(profile, from, from + ENTRY_SECONDS_MAX),
      inPlace,
      inFight: from >= (bossAt ?? Infinity),
      window: RIDE_PACE_SLACK * riddenBetween(profile, from, to),
      trackScale,
      seconds: to - from,
      within: wave.within,
      riddenAfter: (t: number) => riddenBetween(profile, from, from + t),
    }
  })
}

/**
 * A hard-route wave's ride (#720), placed from sample `riderIndex` of the hard route's table: its window and its stretch
 * end at the junction's merge, so its members line the branch (and the lead-in to it) and never the track after it.
 */
export function rideToMerge(route: HardRoute, riderIndex: number, ride: RideAhead): RideAhead {
  const { table, mergeT } = route
  const ahead = (table.s[indexAtT(table, mergeT)] - table.s[riderIndex] + table.length) % table.length
  return { ...ride, window: ahead, until: ahead }
}
/** No group or trackside slot leads the rider by more than this share of a lap. */
export const MAX_LEAD_SHARE = 0.75
