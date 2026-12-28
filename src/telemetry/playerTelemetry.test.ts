import { describe, expect, it } from 'vitest'
import { recordFrame, rideP95Ms } from './playerTelemetry'
import { MAX_LEVELS, MIN_FRAMES } from './telemetryReport'

function ride(runId: number, level: string, ms: number, frames = MIN_FRAMES) {
  for (let i = 0; i < frames; i++) recordFrame(runId, level, ms, 'auto', 1.5)
}

describe('rideP95Ms (#2967)', () => {
  it('times one run alone, not the runs of that level before it', () => {
    ride(1, 'level1', 60)
    expect(rideP95Ms()).toBe(60.25)
    ride(2, 'level1', 16.7)
    expect(rideP95Ms()).toBe(16.75)
  })

  it('is 0 for a run whose every frame was a background stall', () => {
    ride(3, 'level1', 5000)
    expect(rideP95Ms()).toBe(0)
  })

  it("still times a level past the beacon's cap", () => {
    for (let i = 0; i <= MAX_LEVELS; i++) ride(10 + i, `cap${i}`, 30)
    expect(rideP95Ms()).toBe(30.25)
  })
})
