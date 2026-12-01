import { describe, expect, it } from 'vitest'
import budgets from '../budgets.json'
import { planRun } from './shards.mjs'
import { growthMoments, programGateProblem, throttleGateProblem, throttleReport } from './slowPass.mjs'

const moment = (added: number, levelTime: number, events: string[] = []) => ({ added, levelTime, phase: 'playing', events })

describe('programGateProblem (#539)', () => {
  it('passes a run that compiled nothing after the warm-up', () => {
    expect(programGateProblem({ warmup: 40, added: 0, moments: [] })).toBeNull()
    expect(programGateProblem(null)).toBeNull()
  })

  it('fails one that did, naming the moments the programs appeared', () => {
    const p = programGateProblem({ warmup: 40, added: 3, moments: [moment(2, 12.34, ['kill:crow']), moment(1, 40)] })
    expect(p).toMatch(/^programs after warm-up: \+3/)
    expect(p).toContain('+2 at 12.3 s playing (kill:crow); +1 at 40.0 s playing')
  })
})

describe('growthMoments', () => {
  it('shows the first six moments and counts the rest', () => {
    const s = growthMoments({ added: 8, moments: Array.from({ length: 8 }, (_, i) => moment(1, i)) })
    expect(s.match(/\+1 at/g)).toHaveLength(6)
    expect(s).toMatch(/; 2 more\]$/)
    expect(growthMoments({ added: 0, moments: [] })).toBe('')
  })
})

describe('throttleReport', () => {
  it('keeps the throttled levels only, with their frame and program numbers', () => {
    const report = throttleReport(4, [
      { id: 'level1', throttled: { rate: 4, maxMs: 3002.4, count: 73 }, shaders: { added: 0 } },
      { id: 'quality' },
      { id: 'level3', throttled: { rate: 4, maxMs: 4145, count: 65 }, shaders: { added: 2 } },
    ])
    expect(report).toEqual({
      rate: 4,
      levels: {
        level1: { maxFrameMs: 3002, longFrames: 73, programsAfterWarmup: 0 },
        level3: { maxFrameMs: 4145, longFrames: 65, programsAfterWarmup: 2 },
      },
    })
  })
})

describe('throttleGateProblem (#848)', () => {
  const ceilings = { rate: 4, level1: { maxFrameMs: 4600 } }
  const ride = (maxMs: number, count = 30, rate = 4) => ({ rate, maxMs, count })

  it('passes a ride at or under the ceiling, however many frames were over 100 ms, and a level with no throttled ride', () => {
    expect(throttleGateProblem('level1', ride(4600.4, 500), ceilings)).toBeNull()
    expect(throttleGateProblem('level1', null, ceilings)).toBeNull()
  })

  it('fails a longest frame over its ceiling, naming the level, the number and the ceiling', () => {
    expect(throttleGateProblem('level1', ride(4700), ceilings)).toBe(
      'level1 cpu 4x: longest frame 4700 ms, over its 4600 ms ceiling (budgets.json throttle.level1.maxFrameMs)',
    )
  })

  it('fails a level with no ceiling, or a ride at a rate the ceilings were not measured at', () => {
    expect(throttleGateProblem('level2', ride(100), ceilings)).toBe('level2 cpu 4x: no long-frame ceiling (budgets.json throttle.level2.maxFrameMs)')
    expect(throttleGateProblem('level1', ride(100, 1, 6), ceilings)).toBe('level1 cpu 6x: the long-frame ceilings are for cpu 4x')
  })

  it("holds every level the nightly's slow part rides to a ceiling at its rate", () => {
    const slow = planRun({ nightlyPart: 'slow' })
    expect(budgets.throttle.rate).toBe(slow.cpuThrottle)
    for (const id of slow.levels!) expect(throttleGateProblem(id, ride(0, 0, slow.cpuThrottle), budgets.throttle)).toBeNull()
  })
})
