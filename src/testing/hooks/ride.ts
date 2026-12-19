/** The ride: tunnels, dark sections, weather, the Bloom, jumping the coaster along its track, breaks and the track switch. */
import { getLevelConfig } from '@/levels/LevelRegistry'
import { useGameStore } from '@/store/useGameStore'
import { rideProgress } from '@/track/rideProgress.hot'
import { breakSpanAt } from '@/track/trackBreaks.hot'
import type { RideBeat } from '@/types/level'
import { e2eRide, e2eSwitch, runTally } from '../e2eState'
import { _camDir, _toPickup, _v, _w, probe } from './shared'
import { defineHook } from './defineHook'

declare module '../e2eHook' {
  interface SCTestApi {
    /** Track set-pieces (#332): the level's tunnels as track fractions (`spans`), the one the car is in (-1: none) and how
     *  deep (`tunnelDepth`, 0–1), set by the coaster camera. */
    tunnel: { spans: { from: number; to: number }[]; index: number; depth: number }
    /** Dark sections (#752): the level's as track fractions, how dark the ride is now (0–1) and the muzzle flash's light
     *  intensity, set by `DarkSections` each frame. */
    darkSection: { spans: { from: number; to: number }[]; depth: number; flash: number }
    /** The level's weather pulse (#798), set by `Weather` each frame: its strength (0–1), streaks drawn and the fog now
     *  against the biome's own. null on a level without weather. */
    weather: { kind: string; envelope: number; streaks: number; fogNear: number; fogFar: number; baseFogNear: number; baseFogFar: number } | null
    /** Level 8's Bloom (#1418), set by `Bloom` each frame: how grown the jungle is (0–1), and as track fractions (`rideTo`)
     *  where it wakes (the passage's east door) and the middle of its grown nave (the helix). null on any other level. */
    bloom: { growth: number; wake: number; nave: number } | null
    /** Level 9's clouds part (#1400), set by the sky's `Features` each frame: the hole's mean radius (0 while the cloud sea is
     *  whole) and the track fractions it tears at and is full by (`cloudParting.ts`). null on any other level. */
    cloudHole: { radius: number; tear: number; full: number } | null
    /** Seconds the coaster rides per second of level time (in steps of at most 3/60 s, the game's per-frame ride cap);
     *  null rides the frame time. With `timerStepMax` it puts the ride at the same track point for a level time on any runner;
     *  the camera's look, rig and shake run on the level time with it. */
    rideRate: number | null
    /** Set to a track fraction (0–1) to jump the coaster there on its next frame. */
    rideTo: number | null
    /** Set to a speed (0–1 between the level's min and max velocity) to put the coaster at it on its next frame. */
    rideSpeed: number | null
    /** The coaster's track fraction (0–1) on its last frame (`rideProgress()` in `track/rideProgress.hot.ts`). */
    readonly rideProgress: number
    /** Game seconds the camera has ridden (playing frames' level-time step, 0 before GO and while paused), counted up by
     *  `CoasterCamera`: a clock for holding a ride point that doesn't depend on the runner's frame rate. */
    rideClock: number
    /** The current level's v2 ride beats (`TrackParams.rideV2.beats`: a track fraction and the second it lands on); [] without one. */
    rideBeats: () => readonly RideBeat[]
    /** On a v2 ride, the track fraction 1.5 s before its top speed (`rideV2.ts` `planFastestLeadT`), set by `CoasterCamera`; null otherwise. */
    rideFastest: number | null
    /** Breaks the track's breakable span (#1498) under lap fraction `t`, as a rock landing there does. Whether one broke. */
    breakTrackAt: (t: number) => boolean
    // ── Shoot-to-switch junction (issue #702) ──
    /**
     * The level's switch sign (null on a level without a junction): its track t, the junction's fork and merge, the route it
     * is set to, still open?, where it is on screen, and which way the camera rides now (`shared` outside the junction).
     */
    trackSwitch: () => E2ESwitch | null
  }
}

export interface E2ESwitch {
  t: number
  from: number
  to: number
  hard: boolean
  riding: 'easy' | 'hard' | 'shared'
  /** The sign still takes a shot: its target is registered, which it is until the car first passes it in the run (#779). */
  open: boolean
  /** The run's kill-count total: a hard-route wave joins it when it arrives (#720). */
  totalEnemies: number
  /** Enemies gone unscored so far this run, which the kill count's total leaves out. */
  escaped: number
  /** The level's hard-route wave (`EnemyWave.route` 'hard', from its roster's `branch`): banner, size and second; null without one. */
  branchWave: { label: string; count: number; at: number } | null
  x: number
  y: number
  ndcX: number
  ndcY: number
  onScreen: boolean
  distance: number
}

function readSwitch(): E2ESwitch | null {
  const cam = probe.camera
  const s = e2eSwitch.state
  if (!cam || !s) return null
  cam.getWorldPosition(_w)
  const { position, t } = s.pose
  const { from, to, branch } = s.junction
  const ride = rideProgress()
  let riding: E2ESwitch['riding'] = 'shared'
  if (ride > from + 0.1 * (to - from) && ride < to - 0.1 * (to - from)) {
    const easy = s.main.getPointAt(ride).distanceTo(_w)
    riding = branch.getPointAt((ride - from) / (to - from)).distanceTo(_w) < easy ? 'hard' : 'easy'
  }
  _v.copy(position).project(cam)
  const ahead = _toPickup.copy(position).sub(_w).dot(cam.getWorldDirection(_camDir)) > 0
  return {
    t,
    from,
    to,
    hard: useGameStore.getState().route === 'hard',
    riding,
    open: s.open(),
    totalEnemies: useGameStore.getState().totalEnemies,
    escaped: runTally.escaped.size,
    branchWave: readBranchWave(),
    x: ((_v.x + 1) / 2) * probe.size.width,
    y: ((1 - _v.y) / 2) * probe.size.height,
    ndcX: _v.x,
    ndcY: _v.y,
    onScreen: ahead && Math.abs(_v.x) <= 1 && Math.abs(_v.y) <= 1,
    distance: position.distanceTo(_w),
  }
}

function readBranchWave(): E2ESwitch['branchWave'] {
  const level = useGameStore.getState().currentLevel
  const wave = (level ? getLevelConfig(level)?.enemies : undefined)?.find((e) => e.route === 'hard')
  return wave ? { label: wave.waveLabel ?? '', count: wave.count, at: wave.spawnDelay ?? 0 } : null
}

export default defineHook({
  install: () => ({
    tunnel: { spans: [], index: -1, depth: 0 },
    darkSection: { spans: [], depth: 0, flash: 0 },
    weather: null,
    bloom: null,
    cloudHole: null,
    rideRate: null,
    rideTo: null,
    rideSpeed: null,
    get rideProgress() { return rideProgress() },
    rideClock: 0,
    rideFastest: null,
    rideBeats: () => e2eRide.beats,
    breakTrackAt: breakSpanAt,
    trackSwitch: readSwitch,
  }),
})
