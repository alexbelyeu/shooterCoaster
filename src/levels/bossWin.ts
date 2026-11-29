/**
 * A boss win ends the run early (#961): once the boss is beaten and nothing is left to shoot or still to come, the
 * defeat's sting and fireworks play out for `BOSS_WIN_HOLD_SECONDS` and the results follow, through the timer's own end.
 * Nothing scorable is skipped, so scores, `maxScore` and stars are untouched: an enemy left alive counts as gone only
 * when the rest of the run could never shoot it (`outOfReach`, #983).
 */
import { RUN_SECONDS } from './pacing'
import { distanceAtT, indexAtT, tAtDistance, type ArcTable } from '@/track/arcLength'
import { BASE_VERTICAL_FOV, MAX_FOV_KICK_DEG, MAX_VERTICAL_FOV } from '@/track/cameraFov.hot'
import { MAX_LOOK_AHEAD_DEG } from '@/track/cameraRig.hot'
import { rideProfile, riddenAt, type RideSpeeds } from '@/track/ridePhysics'
import type { EnemyType } from '@/types/level'
import type { Vec3 } from '@/utils/vec3'
import { sightClear, type HeightFunction } from '@/utils/terrainNoise'

/** Game seconds from the clear to the results: the boss's defeat sting and fireworks. */
export const BOSS_WIN_HOLD_SECONDS = 3

/**
 * Whether the run has nothing left once its boss is beaten: no enemy left to kill (`enemies`, the spawner's remaining
 * count, waves still to arrive included, less those out of reach for the rest of the run, `outOfReach`), no golden balloon still up and no wave still due (`nextWaveDue`, null once
 * every wave is in, a hard-route wave the run skipped included).
 */
export function nothingLeft(bossBeaten: boolean, enemies: number, golden: number, waveDue: number | null): boolean {
  return bossBeaten && enemies <= 0 && golden <= 0 && waveDue === null
}

/** Level time a run cleared at `clearedAt` ends at, or null when the timer would end it first (cleared in its last seconds). */
export function bossWinEndsAt(clearedAt: number, runSeconds = RUN_SECONDS): number | null {
  const at = clearedAt + BOSS_WIN_HOLD_SECONDS
  return at < runSeconds ? at : null
}

/**
 * Enemies that follow the rider (#983): a crow, toucan or skua the rider has passed flies back round in front of it
 * (`FlapBird`, `leftBehind.hot.ts`), so it is never out of reach.
 */
export const FOLLOWS_RIDER: ReadonlySet<string> = new Set<EnemyType>(['crow', 'toucan', 'skua'])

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

const tanDeg = (deg: number) => Math.tan((deg * Math.PI) / 180)

/**
 * How far off the track's heading the view reaches (#1133), as tangents: the camera follows the track and the player
 * never turns it, so its frame plus the most its look leads the track (`MAX_LOOK_AHEAD_DEG`) is all a rider ever sees.
 * A landscape screen, however wide, shows at most the base FOV and its kicks up and down (`LANDSCAPE_REACH_TAN`); a
 * portrait one, widened to the cap, a little more up and down but no more than that to the side (`PORTRAIT_REACH_TAN`,
 * both ways). Level 1's balloons rise high over the rails, where the cone alone counted them in view.
 */
export const LANDSCAPE_REACH_TAN = tanDeg((BASE_VERTICAL_FOV + MAX_FOV_KICK_DEG) / 2 + MAX_LOOK_AHEAD_DEG)
export const PORTRAIT_REACH_TAN = tanDeg(MAX_VERTICAL_FOV / 2 + MAX_LOOK_AHEAD_DEG)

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

/**
 * Whether an enemy at `p` is out of the rider's reach for the rest of the run once the boss is beaten (#983): from no
 * point of the track the rest of the run rides (from the rider's track parameter `t` at `levelTime` to the run's end,
 * wrapping round the loop) is it within `range` (its kind's shootable distance, `maxReadableDistance`), in view and in
 * sight. In view: less than ~78° off the track's heading (cosine 0.2; the view looks along the track, never back, but
 * leads it into a turn), back along it where the seat rides backwards (#1124: level 5 rides out its boss fight facing
 * back, and an enemy ahead of the rails is behind the rider), either way where the seat turns round, and inside some screen's
 * frame (`LANDSCAPE_REACH_TAN`, `PORTRAIT_REACH_TAN`, #1133; on a near-vertical stretch, a loop, the cone alone). In sight: no `ground` over the line from the eye
 * (`eyeLift` over the rails) to the enemy's top (`top` over `p`). The rider's own spot is the first point. The walk
 * ends at the run's real end (#1133): the point the profile reaches at `runSeconds`, from GO at the track's start, so it
 * goes round past the seam only on a run that laps. Within that, the ride left is the profile's with a quarter more, as
 * a run that fell behind its profile (slow-mo) has further to its end. Such an enemy could never be shot: it counts as
 * gone for the boss win. Called a few times a second, it allocates nothing.
 */
export function outOfReach(
  p: Vec3, top: number, reach: RunReach, ground: HeightFunction, eyeLift: number, t: number, levelTime: number, range: number, runSeconds = RUN_SECONDS,
): boolean {
  const { table, points, facing } = reach
  const step = table.length / REACH_SAMPLES
  const from = Math.floor(distanceAtT(table, ((t % 1) + 1) % 1) / step)
  const now = riddenAt(reach.profile, levelTime) / step
  const left = Math.max(0, riddenAt(reach.profile, runSeconds) / step - now)
  // How far behind its profile the rider is, in samples (0 when on it or ahead).
  const behind = Math.max(0, now - from - REACH_SAMPLES * Math.round((now - from) / REACH_SAMPLES))
  const steps = Math.max(1, Math.min(REACH_SAMPLES, Math.ceil(1.25 * left) + 2, Math.floor(left + behind) + 1))
  for (let n = 0; n < steps; n++) {
    const s = (from + n) % REACH_SAMPLES
    const i = s * 6
    const x = points[i]
    const y = points[i + 1] + eyeLift
    const z = points[i + 2]
    const d = Math.hypot(p.x - x, p.y - y, p.z - z)
    const hy = points[i + 4]
    const along = (p.x - x) * points[i + 3] + (p.y - y) * hy + (p.z - z) * points[i + 5]
    const ahead = facing[s] === 0 ? Math.abs(along) : facing[s] * along
    // Height off the heading: along the world's up made square to it.
    const flat = 1 - hy * hy
    const rise = flat > 0.2 ? Math.abs(p.y - y - hy * along) / Math.sqrt(flat) : 0
    const side = Math.sqrt(Math.max(0, d * d - along * along - rise * rise))
    const framed = rise <= LANDSCAPE_REACH_TAN * ahead || (rise <= PORTRAIT_REACH_TAN * ahead && side <= PORTRAIT_REACH_TAN * ahead)
    if (d <= range && ahead >= 0.2 * d && framed && sightClear(ground, x, y, z, p.x, p.y + top, p.z)) return false
  }
  return true
}
