/**
 * The judgement on a --shard run's wall time against its budgets.json `smokeSeconds` (#353, #394).
 *
 * CI runners differ in speed: the same commit's level shard takes 1.0 min on one and 1.9 min on another, and the
 * time tracks how fast the runner renders (SwiftShader, on the CPU). The ride measures that as wall ms per rendered
 * frame; a slow runner's budget is scaled by how much slower than a normal runner it rendered that level's ride, up to
 * MAX_RUNNER_SLOWNESS. A normal runner's ride is the level's own (budgets.json `smokeRideMsPerFrame`, #1148): the hall
 * of level 6 renders at twice level 1's cost per frame on every runner, so one figure for all read the level as the
 * runner. A shard with no ride (ui, menus, mobile, level1-steps) reads the runner from a fixed render probe instead
 * (`runnerProbe.mjs`, #1804).
 *
 * A render probe is not the whole run, though: on 18 Dec 2026 (#1935) the slowest CI runners took ~2x a normal one's wall
 * time on every shard while their rides rendered only ~1.66x slower, and the probe never once read a slow runner (191 runs:
 * mobile anywhere from 2.8 to 6.6 min with no probe scaling). Two fixes. The runner is also read from how long CI took to
 * build the commit on that machine (`npm run build`, timed by ci.yml into SC_BUILD_SECONDS): a fixed, CPU-bound job that
 * tracks the runner on every shard, a ride or not (33 s on a normal runner, 48-54 s on the slow ones). And a shard's wall
 * time grows faster than the runner's slowness: its budget scales by the slowness to the power WALL_PER_RUNNER, still
 * capped at MAX_RUNNER_SLOWNESS, so the latest any run may pass is unchanged; only a moderately slow runner gets there
 * sooner. A normal runner (slowness 1) keeps the plain budget.
 *
 * Over that allowance is a warning, not a failure (#487: `ui shard took 2.1 min, budget 2.0` and `mobile 4.0 / 4.0`
 * failed runs with every check green): a shard fails only past FAIL_FACTOR times it. A slow creep is the watchdog's
 * `creep:` finding, which reads the trend instead of one run.
 */

/** The most a slow runner scales a budget by: the slowest CI runners took ~2x a normal one's wall time on a shard (#1935). */
export const MAX_RUNNER_SLOWNESS = 2
/**
 * A shard's wall time over a normal runner's grows as the runner's slowness to this power (#1935: level7 2.0x at a ride
 * 1.66x slower, level6 1.8x at 1.4x, mobile 2.0x at a build 1.45x slower; fitted over 191 CI shard runs, 17-18 Dec).
 */
export const WALL_PER_RUNNER = 1.5
/**
 * `npm run build` on a normal CI runner, seconds: the lower quartile of 191 smoke jobs' build steps (17-18 Dec 2026, #1935;
 * min 28, median 38, slow runners 48-54). It grows slowly with the code; lowering it loosens every shard on CI.
 */
export const NORMAL_BUILD_SECONDS = 33
/** A shard fails only past this multiple of its allowance (the budget, scaled for a slow runner); up to it, it warns. */
export const FAIL_FACTOR = 1.5
/** CI stops a shard still running at this multiple of its budget, past the latest a slow runner may pass. */
export const WATCHDOG_FACTOR = MAX_RUNNER_SLOWNESS * FAIL_FACTOR * 1.15
/** Seconds the watchdog leaves before the CI job's own timeout, for writing results.json and uploading the artifact. */
export const JOB_END_MARGIN = 60

/**
 * When CI's watchdog stops a shard, in seconds from now: at WATCHDOG_FACTOR times its budget, or sooner when the job's
 * timeout (`deadline`, epoch seconds, SC_JOB_DEADLINE from ci.yml) would cancel it first. #2212: on a runner that took
 * 4 min over `npm ci` and 205 s to build, level1-steps (budget 300, watchdog 17.3 min) had 16.6 min of its 25 left, so
 * the job was cancelled with no time result and no failing step named.
 */
export function watchdogSeconds({ budget, deadline = null, now }) {
  const atFactor = WATCHDOG_FACTOR * budget
  if (!Number.isFinite(deadline)) return { seconds: atFactor, byDeadline: false }
  const left = Math.max(0, deadline - now - JOB_END_MARGIN)
  return left < atFactor ? { seconds: left, byDeadline: true } : { seconds: atFactor, byDeadline: false }
}

/** Wall ms per rendered frame of the run's rides (the slowest, if more than one), or null with no ride. */
export function rideMsPerFrame(results) {
  const ms = results.map((r) => r.rideMsPerFrame).filter((v) => Number.isFinite(v) && v > 0)
  return ms.length ? Math.max(...ms) : null
}

/**
 * How much slower than a normal CI runner this one rendered the ride (`normalMsPerFrame`, the shard's
 * `smokeRideMsPerFrame`): 1 (normal or faster, or no ride) .. MAX_RUNNER_SLOWNESS.
 */
export function runnerSlowness(msPerFrame, normalMsPerFrame) {
  if (msPerFrame === null || !(normalMsPerFrame > 0)) return 1
  return Math.min(MAX_RUNNER_SLOWNESS, Math.max(1, msPerFrame / normalMsPerFrame))
}

/** How much slower than a normal runner this one built the commit: 1 (normal, faster, or not timed) .. MAX_RUNNER_SLOWNESS. */
export function buildSlowness(buildSeconds) {
  return Number.isFinite(buildSeconds) && buildSeconds > 0 ? runnerSlowness(buildSeconds, NORMAL_BUILD_SECONDS) : 1
}

/** How much longer than on a normal runner a shard takes on one `slowness` times slower (WALL_PER_RUNNER), capped. */
export function wallSlowness(slowness) {
  return Math.min(MAX_RUNNER_SLOWNESS, slowness ** WALL_PER_RUNNER)
}

/**
 * What the run measured the runner by: its rides against the shard's normal ride (`shardRideNormal`), or with no ride the
 * probe (`probeMs`) against a normal runner's (`probeNormal`). `msPerFrame` is null when it measured neither.
 */
export function runnerMeasure({ results, shardRideNormal, probeMs, probeNormal }) {
  const ride = rideMsPerFrame(results)
  if (ride !== null) return { source: 'ride', msPerFrame: ride, normalMsPerFrame: shardRideNormal }
  if (Number.isFinite(probeMs) && probeMs > 0) return { source: 'probe', msPerFrame: probeMs, normalMsPerFrame: probeNormal }
  return { source: null, msPerFrame: null, normalMsPerFrame: undefined }
}

const min = (s) => (s / 60).toFixed(1)

/**
 * `ok` is false only when the shard ran past FAIL_FACTOR times its allowance on CI (`enforced`); `level` is its GitHub
 * annotation level. Over the plain budget but within that passes with a warning. The runner is as slow as the slower of
 * its render (`msPerFrame` over `normalMsPerFrame`, from the ride or the probe: `source`) and its build (`buildSeconds`
 * over NORMAL_BUILD_SECONDS); the budget scales by `wallSlowness` of that.
 */
export function judgeShardTime({ shard, seconds, budget, msPerFrame, normalMsPerFrame, enforced, source = 'ride', buildSeconds = null }) {
  const render = runnerSlowness(msPerFrame, normalMsPerFrame)
  const build = buildSlowness(buildSeconds)
  const measured = Math.max(render, build)
  const slowness = wallSlowness(measured)
  const allowed = budget * slowness
  const failsAt = allowed * FAIL_FACTOR
  const judged = { slowness, render, build, allowed, failsAt }
  const base = `${shard} shard took ${min(seconds)} min, budget ${min(budget)}`
  const read = [
    render > 1 && `${source} ${Math.round(msPerFrame)} ms/frame, ${render.toFixed(1)}x a normal ${normalMsPerFrame}`,
    build > 1 && `build ${Math.round(buildSeconds)} s, ${build.toFixed(1)}x a normal ${NORMAL_BUILD_SECONDS}`,
  ].filter(Boolean)
  const runner = measured > 1 ? `slow runner (${read.join('; ')}: ${slowness.toFixed(1)}x the time) allows ${min(allowed)}` : ''
  if (seconds <= budget) return { ok: true, level: 'notice', text: base, ...judged }
  if (seconds <= allowed) return { ok: true, level: 'warning', text: `${base}: over, within what a ${runner}`, ...judged }
  const text = runner ? `${base}, and a ${runner}` : base
  if (seconds <= failsAt) return { ok: true, level: 'warning', text: `${text}: over, fails past ${min(failsAt)}`, ...judged }
  if (!enforced) return { ok: true, level: 'warning', text: `${text} (over; enforced on CI only)`, ...judged }
  return { ok: false, level: 'error', text: `${text}, fails past ${min(failsAt)}`, ...judged }
}
