import { describe, expect, it } from 'vitest'
import type { LoadStage } from './loadProgress'
import { createLoadWatchdog, STALL_MS, stalledStage, type LoadWatchdog } from './loadWatchdog'

/** Ticks `ms` of frames `frameMs` apart from `from`; the last answer. */
function run(dog: LoadWatchdog, stage: LoadStage, ms: number, { from = 0, frameMs = 100, moves = (_t: number) => 0 } = {}) {
  let stalled: LoadStage | null = null
  for (let t = 0; t <= ms; t += frameMs) stalled = stalledStage(dog, from + t, moves(t), stage)
  return stalled
}

describe('loadWatchdog', () => {
  it('never flags a load that is slow but moving', () => {
    const everyFifteenSeconds = (t: number) => Math.floor(t / 15_000)
    const dog = createLoadWatchdog()
    for (let t = 0; t <= 600_000; t += 100) expect(stalledStage(dog, t, everyFifteenSeconds(t), 'shaders')).toBeNull()
  })

  it.each(['chunk', 'scene', 'shaders', 'audio'] as const)('flags a still %s by name, at its limit and not before', (stage) => {
    expect(run(createLoadWatchdog(), stage, STALL_MS[stage] - 100)).toBeNull()
    expect(run(createLoadWatchdog(), stage, STALL_MS[stage])).toBe(stage)
  })

  it('takes the flag back once the load moves again', () => {
    const dog = createLoadWatchdog()
    expect(run(dog, 'chunk', STALL_MS.chunk)).toBe('chunk')
    expect(stalledStage(dog, STALL_MS.chunk + 100, 1, 'scene')).toBeNull()
  })

  it("doesn't count a background tab's paused frames", () => {
    const dog = createLoadWatchdog()
    run(dog, 'shaders', 5000)
    expect(stalledStage(dog, 3_600_000, 0, 'shaders')).toBeNull()
    expect(run(dog, 'shaders', 5000, { from: 3_600_000 })).toBeNull()
  })
})
