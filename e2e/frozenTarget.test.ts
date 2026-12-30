import { afterEach, describe, expect, it, vi } from 'vitest'
import { frozenEnemyTarget, holdLevel } from './steps/target.mjs'

/** A page whose level hangs its next wave at 14 s, in view of a car that is where the level time has it, give or take 2 s. */
function fakePage({ frameMs }: { frameMs: number }) {
  const api = {
    frames: 0, level: 10, ride: 10, timeScale: 1,
    holdLevelTime: false, rideRate: null as number | null,
    setTimeScale: (scale: number) => { api.timeScale = scale },
    phase: () => 'playing',
    nextWave: () => ({ due: 14, levelTime: api.level }),
    shootablePoints: () => (api.level >= 14 && Math.abs(api.ride - api.level) < 2 ? [{ id: 'balloon', x: 1, y: 1, hitPx: 20 }] : []),
  }
  vi.stubGlobal('window', { __SC_TEST__: api })
  const frame = () => {
    const seconds = (frameMs / 1000) * api.timeScale
    api.frames++
    api.ride += seconds * (api.rideRate ?? 1)
    if (!api.holdLevelTime) api.level += seconds
  }
  let shown = 0
  return {
    api,
    evaluate: async (fn: (arg: unknown) => unknown, arg?: unknown) => fn(arg),
    waitForTimeout: async (ms: number) => {
      vi.setSystemTime(Date.now() + ms)
      for (shown += ms; shown >= frameMs; shown -= frameMs) frame()
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the search for an enemy to tap', () => {
  it('finds the next wave however long the level was held (#3122)', async () => {
    vi.useFakeTimers()
    const page = fakePage({ frameMs: 250 })
    await holdLevel(page)
    await page.waitForTimeout(38_000)
    expect(await frozenEnemyTarget(page, { shootable: true })).toMatchObject({ id: 'balloon' })
    // The hold is back, the car with it.
    expect(page.api).toMatchObject({ holdLevelTime: true, rideRate: 0, timeScale: 0 })
  })
})
