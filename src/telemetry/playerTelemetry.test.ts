import { describe, expect, it } from 'vitest'
import { recordFrame, rideP95Ms } from './playerTelemetry'
import { MAX_LEVELS, MIN_FRAMES } from './telemetryReport'

function ride(runId: number, level: string, ms: number, frames = MIN_FRAMES) {
  for (let i = 0; i < frames; i++) recordFrame(runId, level, ms, 'auto', 1.5)
}

describe('rideP95Ms (#2967)', () => {
  it('times one run alone, not the runs of that level before it', () => {
    ride(1, 'level1', 60)
    expect(rideP95Ms(1)).toBe(60.25)
    ride(2, 'level1', 16.7)
    expect(rideP95Ms(2)).toBe(16.75)
    expect(rideP95Ms(1)).toBeNull()
  })

  it('is null for a run with too few frames, or none', () => {
    ride(3, 'level1', 20, MIN_FRAMES - 1)
    expect(rideP95Ms(3)).toBeNull()
    expect(rideP95Ms(4)).toBeNull()
  })

  it('still times a level past the beacon\'s cap', () => {
    for (let i = 0; i <= MAX_LEVELS; i++) ride(10 + i, `cap${i}`, 30)
    expect(rideP95Ms(10 + MAX_LEVELS)).toBe(30.25)
  })
})
