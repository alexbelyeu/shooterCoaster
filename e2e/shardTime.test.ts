import { describe, expect, it } from 'vitest'
import { FAIL_FACTOR, MAX_RUNNER_SLOWNESS, WATCHDOG_FACTOR, judgeShardTime, rideMsPerFrame, runnerSlowness } from './shardTime.mjs'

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
    expect(r).toMatchObject({ ok: true, level: 'warning' })
    expect(r.allowed).toBeCloseTo(315)
    expect(r.text).toBe('level5 shard took 4.2 min, budget 3.0: over, within what a slow runner (ride 525 ms/frame, 1.8x a normal 300) allows 5.3')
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
    expect(judge(400, 450)).toMatchObject({ ok: true, level: 'warning', text: 'level5 shard took 6.7 min, budget 3.0, and a slow runner (ride 450 ms/frame, 1.5x a normal 300) allows 4.5: over, fails past 6.8' })
    const slow = judge(410, 450)
    expect(slow).toMatchObject({ ok: false, level: 'error' })
    expect(slow.text).toBe('level5 shard took 6.8 min, budget 3.0, and a slow runner (ride 450 ms/frame, 1.5x a normal 300) allows 4.5, fails past 6.8')
  })

  it('only warns off CI', () => {
    expect(judge(400, 290, false)).toMatchObject({ ok: true, level: 'warning', text: 'level5 shard took 6.7 min, budget 3.0 (over; enforced on CI only)' })
  })

  it('stops a run only after the latest a slow runner may pass', () => {
    expect(WATCHDOG_FACTOR).toBeGreaterThan(MAX_RUNNER_SLOWNESS * FAIL_FACTOR)
  })
})
