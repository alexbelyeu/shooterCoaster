import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import budgets from '../budgets.json'
import { normalProbeMsPerFrame } from './runnerProbe.mjs'
import {
  FAIL_FACTOR, JOB_END_MARGIN, MAX_RUNNER_SLOWNESS, NORMAL_BUILD_SECONDS, WALL_PER_RUNNER, WATCHDOG_FACTOR,
  buildSlowness, judgeShardTime, rideMsPerFrame, runnerMeasure, runnerSlowness, wallSlowness, watchdogSeconds,
} from './shardTime.mjs'

const NORMAL = 300
const judge = (seconds: number, msPerFrame: number | null, enforced = true) =>
  judgeShardTime({ shard: 'level5', seconds, budget: 180, msPerFrame, normalMsPerFrame: NORMAL, enforced })

describe('rideMsPerFrame', () => {
  it('takes the slowest ride and ignores results without one', () => {
    expect(rideMsPerFrame([{ id: 'title' }, { id: 'level5', rideMsPerFrame: 420 }, { id: 'level5-shot' }])).toBe(420)
    expect(rideMsPerFrame([{ rideMsPerFrame: 300 }, { rideMsPerFrame: 450 }])).toBe(450)
    expect(rideMsPerFrame([{ id: 'title' }, { rideMsPerFrame: null }, { rideMsPerFrame: Infinity }])).toBeNull()
  })
})

describe('runnerSlowness', () => {
  it('is 1 on a normal or fast runner, or with no ride', () => {
    expect(runnerSlowness(null, NORMAL)).toBe(1)
    expect(runnerSlowness(NORMAL, NORMAL)).toBe(1)
    expect(runnerSlowness(200, NORMAL)).toBe(1)
  })
  it('scales with the ride frame time over a normal one, capped', () => {
    expect(runnerSlowness(450, NORMAL)).toBeCloseTo(1.5)
    expect(runnerSlowness(5000, NORMAL)).toBe(MAX_RUNNER_SLOWNESS)
  })
  it('reads a level that is costly to render as a normal runner, not a slow one (#1148)', () => {
    expect(runnerSlowness(1000, 900)).toBeCloseTo(1.11)
    expect(runnerSlowness(1763, 900)).toBeCloseTo(1.96)
  })
  it('is 1 with no normal ride for the shard', () => {
    expect(runnerSlowness(450, undefined)).toBe(1)
  })
})

describe('judgeShardTime', () => {
  it('passes a shard within its budget', () => {
    expect(judge(100, 280)).toMatchObject({ ok: true, level: 'notice', text: 'level5 shard took 1.7 min, budget 3.0' })
  })

  it('passes a slow runner over budget but within its allowance, with a warning (#394)', () => {
    const r = judge(252, 525)
    expect(r).toMatchObject({ ok: true, level: 'warning', render: 1.75 })
    expect(r.allowed).toBeCloseTo(360)
    expect(r.text).toBe('level5 shard took 4.2 min, budget 3.0: over, within what a slow runner (ride 525 ms/frame, 1.8x a normal 300: 2.0x the time) allows 6.0')
  })

  it('passes a shard a little over its budget with a warning (#487)', () => {
    expect(judge(189, null)).toMatchObject({ ok: true, level: 'warning', text: 'level5 shard took 3.1 min, budget 3.0: over, fails past 4.5' })
    expect(judge(200, 290)).toMatchObject({ ok: true, level: 'warning', failsAt: 270 })
  })

  it('fails past FAIL_FACTOR times the allowance on a normal runner, or with no ride', () => {
    expect(judge(271, 290)).toMatchObject({ ok: false, level: 'error', text: 'level5 shard took 4.5 min, budget 3.0, fails past 4.5' })
    expect(judge(271, null)).toMatchObject({ ok: false, failsAt: 180 * FAIL_FACTOR })
  })

  it('fails a slow runner past FAIL_FACTOR times its allowance, and warns between', () => {
    // A ride 1.5x slower: the shard may take 1.5 ** WALL_PER_RUNNER = 1.84x, so it fails past 180 * 1.84 * 1.5 = 496 s.
    const warned = judge(490, 450)
    expect(warned).toMatchObject({ ok: true, level: 'warning' })
    expect(warned.failsAt).toBeCloseTo(496, 0)
    expect(warned.text).toBe('level5 shard took 8.2 min, budget 3.0, and a slow runner (ride 450 ms/frame, 1.5x a normal 300: 1.8x the time) allows 5.5: over, fails past 8.3')
    const slow = judge(500, 450)
    expect(slow).toMatchObject({ ok: false, level: 'error' })
    expect(slow.text).toBe('level5 shard took 8.3 min, budget 3.0, and a slow runner (ride 450 ms/frame, 1.5x a normal 300: 1.8x the time) allows 5.5, fails past 8.3')
  })

  it('never lets a run pass later than MAX_RUNNER_SLOWNESS * FAIL_FACTOR times its budget, however slow the runner', () => {
    const r = judgeShardTime({ shard: 'level5', seconds: 600, budget: 180, msPerFrame: 5000, normalMsPerFrame: NORMAL, enforced: true, buildSeconds: 500 })
    expect(r.failsAt).toBe(180 * MAX_RUNNER_SLOWNESS * FAIL_FACTOR)
    expect(r.ok).toBe(false)
  })

  it('only warns off CI', () => {
    expect(judge(400, 290, false)).toMatchObject({ ok: true, level: 'warning', text: 'level5 shard took 6.7 min, budget 3.0 (over; enforced on CI only)' })
  })

  it('stops a run only after the latest a slow runner may pass', () => {
    expect(WATCHDOG_FACTOR).toBeGreaterThan(MAX_RUNNER_SLOWNESS * FAIL_FACTOR)
  })

  it('stops a run before the CI job timeout would cancel it (#2212)', () => {
    // level1-steps on 21 Dec: the smoke started 8.5 min into a 25 min job, with a 17.3 min watchdog.
    const now = 1_000_000
    const deadline = now + 16.5 * 60
    expect(watchdogSeconds({ budget: 300, deadline, now })).toEqual({ seconds: deadline - now - JOB_END_MARGIN, byDeadline: true })
    expect(watchdogSeconds({ budget: 300, deadline: now + 3600, now })).toEqual({ seconds: WATCHDOG_FACTOR * 300, byDeadline: false })
    expect(watchdogSeconds({ budget: 300, deadline: null, now })).toEqual({ seconds: WATCHDOG_FACTOR * 300, byDeadline: false })
    expect(watchdogSeconds({ budget: 300, deadline: now + 30, now }).seconds).toBe(0)
  })

  it('reads the deadline ci.yml sets from the smoke job\'s own timeout-minutes', () => {
    const wf = fs.readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
    const job = wf.slice(wf.indexOf('\n  smoke:'), wf.indexOf('\n  smoke:') + 3000)
    const timeout = /timeout-minutes: (\d+)/.exec(job)?.[1]
    const deadline = /SC_JOB_DEADLINE=\$\(\( \$\(date \+%s\) \+ (\d+) \* 60 \)\)/.exec(job)?.[1]
    expect(timeout).toBeDefined()
    expect(deadline).toBe(timeout)
  })
})

describe('a shard with no ride (#1804)', () => {
  const probeNormal = normalProbeMsPerFrame(budgets.smokeRideMsPerFrame.level1)
  const mobile = (seconds: number, probeMs: number | null) => {
    const m = runnerMeasure({ results: [{ id: 'mobile-level1' }], shardRideNormal: undefined, probeMs, probeNormal })
    return judgeShardTime({ shard: 'mobile', seconds, budget: budgets.smokeSeconds.mobile, enforced: true, ...m })
  }

  it('reads the runner from the probe, and from the ride when there is one', () => {
    expect(probeNormal).toBe(87)
    expect(runnerMeasure({ results: [{ id: 'mobile' }], shardRideNormal: undefined, probeMs: 120, probeNormal: 87 }))
      .toEqual({ source: 'probe', msPerFrame: 120, normalMsPerFrame: 87 })
    expect(runnerMeasure({ results: [{ rideMsPerFrame: 500 }], shardRideNormal: 450, probeMs: 120, probeNormal: 87 }))
      .toEqual({ source: 'ride', msPerFrame: 500, normalMsPerFrame: 450 })
    expect(runnerMeasure({ results: [], shardRideNormal: undefined, probeMs: null, probeNormal: 87 }).msPerFrame).toBeNull()
  })

  it('passes run 48681163930 (mobile, 7.1 min, every check green) on a runner the probe reads as slow', () => {
    const r = mobile(426, 1.4 * probeNormal!)
    expect(r).toMatchObject({ ok: true, level: 'warning' })
    expect(r.text).toBe('mobile shard took 7.1 min, budget 4.0, and a slow runner (probe 122 ms/frame, 1.4x a normal 87: 1.7x the time) allows 6.6: over, fails past 9.9')
  })

  it('still fails a ride-less shard that is slow on a normal runner, or with no probe', () => {
    expect(mobile(426, probeNormal!)).toMatchObject({ ok: false, level: 'error' })
    expect(mobile(426, null)).toMatchObject({ ok: false, text: 'mobile shard took 7.1 min, budget 4.0, fails past 6.0' })
  })
})

describe('a runner read by its build and wall time scaled past the render (#1935)', () => {
  it('reads the build against a normal runner\'s, 1 when not timed', () => {
    expect(NORMAL_BUILD_SECONDS).toBe(33)
    expect(buildSlowness(null)).toBe(1)
    expect(buildSlowness(30)).toBe(1)
    expect(buildSlowness(49.5)).toBeCloseTo(1.5)
    expect(buildSlowness(300)).toBe(MAX_RUNNER_SLOWNESS)
  })

  it('scales a shard\'s time by the runner\'s slowness to WALL_PER_RUNNER, capped', () => {
    expect(wallSlowness(1)).toBe(1)
    expect(wallSlowness(1.2)).toBeCloseTo(1.2 ** WALL_PER_RUNNER)
    expect(wallSlowness(1.66)).toBe(MAX_RUNNER_SLOWNESS)
  })

  // level7's smokeSeconds when #1934 ran (re-baselined to 390 on 21 Dec, #2198): these cases pin that run.
  const LEVEL7_BUDGET_1934 = 210

  it('warns on #1934 (level7 8.9 min, ride 1493 ms/frame on a 900 normal, built in 49 s), with every check green', () => {
    const level7 = (buildSeconds: number | null) => judgeShardTime({
      shard: 'level7', seconds: 537, budget: LEVEL7_BUDGET_1934, msPerFrame: 1493,
      normalMsPerFrame: budgets.smokeRideMsPerFrame.level7, enforced: true, buildSeconds,
    })
    expect(level7(49)).toMatchObject({
      ok: true, level: 'warning',
      text: 'level7 shard took 8.9 min, budget 3.5, and a slow runner (ride 1493 ms/frame, 1.7x a normal 900; build 49 s, 1.5x a normal 33: 2.0x the time) allows 7.0: over, fails past 10.5',
    })
    // The ride alone already says enough once the time scales past it.
    expect(level7(null)).toMatchObject({ ok: true, level: 'warning' })
  })

  it('warns on #1933 (mobile 6.3 min, the probe reading a normal runner, built in 48 s), with every check green', () => {
    const probeNormal = normalProbeMsPerFrame(budgets.smokeRideMsPerFrame.level1)
    const m = runnerMeasure({ results: [{ id: 'mobile-level1' }], shardRideNormal: undefined, probeMs: probeNormal, probeNormal })
    const r = judgeShardTime({ shard: 'mobile', seconds: 380, budget: budgets.smokeSeconds.mobile, enforced: true, buildSeconds: 48, ...m })
    expect(r).toMatchObject({
      ok: true, level: 'warning',
      text: 'mobile shard took 6.3 min, budget 4.0: over, within what a slow runner (build 48 s, 1.5x a normal 33: 1.8x the time) allows 7.0',
    })
  })

  it('still fails a shard that is slow on a normal-speed runner past FAIL_FACTOR times its budget', () => {
    const level7 = judgeShardTime({
      shard: 'level7', seconds: LEVEL7_BUDGET_1934 * FAIL_FACTOR + 1, budget: LEVEL7_BUDGET_1934,
      msPerFrame: budgets.smokeRideMsPerFrame.level7, normalMsPerFrame: budgets.smokeRideMsPerFrame.level7, enforced: true, buildSeconds: NORMAL_BUILD_SECONDS,
    })
    expect(level7).toMatchObject({ ok: false, level: 'error', slowness: 1, text: 'level7 shard took 5.3 min, budget 3.5, fails past 5.3' })
    const mobile = judgeShardTime({
      shard: 'mobile', seconds: 361, budget: budgets.smokeSeconds.mobile, msPerFrame: 87, normalMsPerFrame: 87, source: 'probe', enforced: true, buildSeconds: 32,
    })
    expect(mobile).toMatchObject({ ok: false, level: 'error', slowness: 1 })
  })
})
