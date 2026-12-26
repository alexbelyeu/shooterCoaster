/**
 * A boss win ends the run early (#961): once the boss is beaten and nothing is left to shoot or still to come, the
 * defeat's sting and fireworks play out for `BOSS_WIN_HOLD_SECONDS` and the results follow, through the timer's own end.
 * Nothing scorable is skipped, so scores, `maxScore` and stars are untouched: an enemy left alive counts as gone only
 * when the rest of the run could never shoot it (`outOfReach`, #983).
 */
import { RUN_SECONDS } from './pacing'
import type { ArcTable } from '@/track/arcLength'
import { distanceAtT, indexAtT, tAtDistance } from '@/track/arcLength.hot'
import { rideProfile, type RideSpeeds } from '@/track/ridePhysics'
import { towOf } from '@/track/mechanics'
import { riddenAt, riddenBetween, secondsAtRidden } from '@/track/ridePhysics.hot'
import type { EnemyType, TrackParams } from '@/types/level'
import type { Vec3 } from '@/utils/vec3'
import { sightClear, type HeightFunction } from '@/utils/terrainNoise'
import { BASE_VERTICAL_FOV, MAX_FOV_KICK_DEG, MAX_VERTICAL_FOV, MIN_HORIZONTAL_FOV, horizontalFov } from '@/track/cameraFov.hot'

/** Game seconds from the clear to the results: the boss's defeat sting and fireworks. */
export const BOSS_WIN_HOLD_SECONDS = 3
/** Game seconds from the kill to the results for a boss whose defeat ends the run (`BossSpec.endsRun`, #1498): its fall. */
export const BOSS_KILL_HOLD_SECONDS = 2

/** The encore (#2686): a boss beaten with at least `leastLeft` s of level time to go keeps the run on for up to `seconds`, his prizes to shoot. */
export const ENCORE = { seconds: 5, leastLeft: 4 } as const

/** Level time the encore of a boss beaten at `beatenAt` ends at the latest, or null when too little is left for one. */
export function encoreEndsAt(beatenAt: number, runSeconds = RUN_SECONDS): number | null {
  return runSeconds - beatenAt < ENCORE.leastLeft ? null : Math.min(beatenAt + ENCORE.seconds, runSeconds)
}

/**
 * Whether the run has nothing left once its boss is beaten: no enemy left to kill (`enemies`, the spawner's remaining
 * count, waves still to arrive included, less those out of reach for the rest of the run, `outOfReach`), no golden balloon still up and no wave still due (`nextWaveDue`, null once
 * every wave is in, a hard-route wave the run skipped included).
 */
export function nothingLeft(bossBeaten: boolean, enemies: number, golden: number, waveDue: number | null): boolean {
  return bossBeaten && enemies <= 0 && golden <= 0 && waveDue === null
}

/**
 * Level time a run cleared at `clearedAt` ends at, `hold` later, or null when the timer would end it first (cleared in its
 * last seconds).
 */
export function bossWinEndsAt(clearedAt: number, runSeconds = RUN_SECONDS, hold = BOSS_WIN_HOLD_SECONDS): number | null {
  const at = clearedAt + hold
  return at < runSeconds ? at : null
}

/** Level time the ride's tow sets the car down on the rails, 0 without one: a run is cleared no sooner (#1890). */
export function towSetDownAt(table: ArcTable, speeds: RideSpeeds, mechanics: TrackParams['mechanics']): number {
  const tow = towOf(mechanics)
  return tow ? secondsAtRidden(rideProfile(table, speeds, RUN_SECONDS), distanceAtT(table, tow.to)) : 0
}

/** The soonest a run whose boss was beaten at `beatenAt` can end (level time, #2275), its tow's set-down at `setDownAt`. */
export function soonestEnd(beatenAt: number, setDownAt: number): number {
  return bossWinEndsAt(Math.max(beatenAt, setDownAt)) ?? RUN_SECONDS
}

/**
 * Enemies that follow the rider (#983): a crow, toucan or skua the rider has passed flies back round in front of it
 * (`FlapBird`, `leftBehind.hot.ts`), so it is never out of reach.
 */
export const FOLLOWS_RIDER: ReadonlySet<string> = new Set<EnemyType>(['crow', 'toucan', 'skua'])

/**
 * Enemies that slip away once out of reach (#2173): a bat the rest of the run never has in range, in view and in sight
 * (`outOfReach`) flies off into the dark, a miss, instead of hanging on behind the rider to the end. Level 10's swarms
 * left 70 alive at the Mine Wyrm's fall, every one drawn and ticked for nothing.
 */
export const LEAVES_UNSEEN: ReadonlySet<string> = new Set<EnemyType>(['bat', 'emberWisp', 'fireImp', 'infernalDrake', 'lavaGolem'])

/** Enemies that go as the boss falls (`SNOW_SINK` scatters, #2512): on their way out, they don't hold the run open. */
export const LEAVES_WITH_BOSS: ReadonlySet<string> = new Set<EnemyType>(['snowman', 'snowmanScout', 'snowmanBrute'])

/** How much faster than the ride a follower flies back (`leftBehind.hot.ts`: 1.8 units a 60 Hz frame), units a second. */
export const FLY_BACK_GAIN = 108

/**
 * Whether a follower `distance` from the rider's eye and out of the ride's reach where it is now (`arcToReach` < 0) can't
 * fly back to the rider before the run ends (#1124): none starts back during the boss fight, so one passed then may be
 * thousands of units behind at the defeat, flying back for longer than the run has left (level 2's crows).
 */
export function tooFarToFlyBack(distance: number, levelTime: number, runSeconds = RUN_SECONDS): boolean {
  return distance > FLY_BACK_GAIN * (runSeconds - levelTime)
}

/** Track samples `outOfReach` walks: the loop's arc in this many even steps. */
export const REACH_SAMPLES = 512

/**
 * The run's ride for `outOfReach`, built once per level: `REACH_SAMPLES` points evenly along the track's arc, each
 * (x, y, z, and its unit heading along the track) in `points`, the way the seat faces in `facing` (1 forward, -1 back on
 * a backwards stretch, `ArcTable.backwards`, 0 either way on a step with a turntable in it, where the seat turns round),
 * and the arc ridden at each tenth of a second of the run (`rideProfile`).
 */
export interface RunReach {
  table: ArcTable
  points: Float32Array
  facing: Int8Array
  profile: Float64Array
}

export function runReach(table: ArcTable, speeds: RideSpeeds, runSeconds = RUN_SECONDS): RunReach {
  const points = new Float32Array(REACH_SAMPLES * 6)
  const facing = new Int8Array(REACH_SAMPLES)
  const step = table.length / REACH_SAMPLES
  const at = (i: number) => indexAtT(table, tAtDistance(table, step * (i % REACH_SAMPLES)))
  for (let i = 0; i < REACH_SAMPLES; i++) {
    const k = at(i)
    const next = at(i + 1)
    const dx = table.x[next] - table.x[k]
    const dy = table.y[next] - table.y[k]
    const dz = table.z[next] - table.z[k]
    const d = Math.hypot(dx, dy, dz) || 1
    points.set([table.x[k], table.y[k], table.z[k], dx / d, dy / d, dz / d], i * 6)
    const a = step * i
    const span = table.backwards?.find((w) => a + step >= w.from && a <= w.to)
    facing[i] = span ? (a >= span.from && a + step <= span.to ? -1 : 0) : 1
  }
  return { table, points, facing, profile: rideProfile(table, speeds, runSeconds) }
}

/** Tangents of the half-views of the camera's widest frames, a 21:9 screen and the narrowest phone upright, with the whole FOV kick and some slack. */
const VIEW_LEAD = 5
const RAD = Math.PI / 180
const tanHalf = (fovDeg: number) => Math.tan((fovDeg / 2 + VIEW_LEAD) * RAD)
const TALL_ASPECT = Math.tan((MIN_HORIZONTAL_FOV / 2) * RAD) / Math.tan((MAX_VERTICAL_FOV / 2) * RAD)
const WIDE_V = tanHalf(BASE_VERTICAL_FOV + MAX_FOV_KICK_DEG)
const WIDE_H = tanHalf(horizontalFov(BASE_VERTICAL_FOV + MAX_FOV_KICK_DEG, 21 / 9))
const TALL_V = tanHalf(MAX_VERTICAL_FOV + MAX_FOV_KICK_DEG)
const TALL_H = tanHalf(horizontalFov(MAX_VERTICAL_FOV + MAX_FOV_KICK_DEG, TALL_ASPECT))

/**
 * Whether an enemy at `p` is out of the rider's reach for the rest of the run once the boss is beaten (#983): from no
 * point of the track the rest of the run rides (from the rider's track parameter `t` at `levelTime` to the run's end,
 * wrapping round the loop) is it within `range` (its kind's shootable distance, `maxReadableDistance`), in view and in
 * sight. In view: inside one of the camera's widest frames (`WIDE_*`, `TALL_*`) looking along the track, never back,
 * back along it where the seat rides backwards (#1124: level 5 rides out its boss fight facing back, and an enemy ahead
 * of the rails is behind the rider), either way where the seat turns round, and tipped to the track's own pitch there.
 * Corners count, not just the sides (#1677: level 1's last balloon sits 60° aside and 42° up, in no frame). In sight: no `ground` over the line from the eye
 * (`eyeLift` over the rails) to the enemy's top (`top` over `p`). The rider's own spot is the first point. The walk
 * ends where the rider gets to by `runSeconds` (#1133), going round past the seam only on a run that laps: a rider behind
 * its profile keeps the lag, as the pace follows the spot on the track and a fixed-speed tow never catches up (#1677). Such an enemy could never be shot: it counts as gone for the boss win. Called a few times a second, it allocates nothing.
 */
export function outOfReach(
  p: Vec3, top: number, reach: RunReach, ground: HeightFunction, eyeLift: number, t: number, levelTime: number, range: number, runSeconds = RUN_SECONDS,
): boolean {
  const { table, points, facing, profile } = reach
  const step = table.length / REACH_SAMPLES
  const from = Math.floor(distanceAtT(table, ((t % 1) + 1) % 1) / step)
  const now = riddenAt(profile, levelTime) / step
  // The rider's spot on the lap the profile is on.
  const ridden = from + REACH_SAMPLES * Math.round((now - from) / REACH_SAMPLES)
  const since = Math.min(levelTime, secondsAtRidden(profile, ridden * step))
  const left = riddenBetween(profile, since, since + Math.max(0, runSeconds - levelTime)) / step
  const steps = Math.max(1, Math.min(REACH_SAMPLES, Math.floor(left) + 2))
  for (let n = 0; n < steps; n++) {
    const s = (from + n) % REACH_SAMPLES
    const i = s * 6
    const x = points[i]
    const y = points[i + 1] + eyeLift
    const z = points[i + 2]
    const d = Math.hypot(p.x - x, p.y - y, p.z - z)
    if (d > range) continue
    const along = (p.x - x) * points[i + 3] + (p.y - y) * points[i + 4] + (p.z - z) * points[i + 5]
    const way = facing[s] === 0 ? (along < 0 ? -1 : 1) : facing[s]
    const fx = way * points[i + 3]
    const fz = way * points[i + 5]
    const flat = Math.hypot(fx, fz) || 1
    const forward = ((p.x - x) * fx + (p.z - z) * fz) / flat
    const side = Math.abs((p.x - x) * fz - (p.z - z) * fx) / flat
    if (forward <= 0) continue
    const tilt = Math.abs(Math.asin((p.y - y) / d) - (facing[s] === 0 ? 0 : Math.asin(way * points[i + 4])))
    if (tilt >= Math.PI / 2) continue
    // Projected, an enemy far to the side sits higher in the frame than its tilt alone.
    const across = side / forward
    const up = (Math.tan(tilt) * Math.hypot(forward, side)) / forward
    const inView = (across <= WIDE_H && up <= WIDE_V) || (across <= TALL_H && up <= TALL_V)
    if (inView && sightClear(ground, x, y, z, p.x, p.y + top, p.z)) return false
  }
  return true
}
