import { describe, expect, it } from 'vitest'
import { STAGE, STAGE_AT_MS, stageDue } from './resultsReveal'

/** Rides the reveal with each stage's render holding the next timer back by `lagMs`; returns when it is done. */
function revealMs(lagMs: number): { ms: number; stages: number[] } {
  let stage: number = STAGE.title
  let now = 0
  const stages = []
  while (stage < STAGE.done) {
    now = Math.max(now + lagMs, STAGE_AT_MS[stage + 1])
    stage = stageDue(stage, now)
    stages.push(stage)
  }
  return { ms: now, stages }
}

describe('results reveal', () => {
  it('plays every stage in turn, on time, when frames are quick', () => {
    expect(revealMs(50)).toEqual({ ms: 3500, stages: [1, 2, 3, 4, 5, 6] })
  })

  it('moves on when a timer fires a hair early', () => {
    expect(stageDue(STAGE.title, 349.9)).toBe(STAGE.count)
    expect(stageDue(STAGE.stats, 3499.9)).toBe(STAGE.done)
  })

  it('catches up with the clock on slow frames instead of adding each render to the reveal (#1203)', () => {
    // 3 frames of 1.1 s a stage, the nightly runner's rate: one stage at a time took 6 x 3.3 s.
    expect(revealMs(3300).ms).toBeLessThanOrEqual(3500 + 3300)
  })
})
