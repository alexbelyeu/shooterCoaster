import { afterEach, describe, expect, it, vi } from 'vitest'
import { frozenEnemyTarget, holdLevel, playToFirstEnemy } from './steps/target.mjs'

/** A page whose level hangs its next wave at 14 s, in view of a car that is where the level time has it, give or take 2 s. */
function fakePage({ frameMs }: { frameMs: number }) {
  const api = {
    frames: 0, level: 10, ride: 10, timeScale: 1,
    holdLevelTime: false, rideRate: null as number | null, timerStepMax: null as number | null,
    setTimeScale: (scale: number) => { api.timeScale = scale },
    phase: () => 'playing',
    nextWave: () => ({ due: 14, levelTime: api.level }),
    rideLevelTime: () => api.level,
    stats: () => ({ onScreenEnemies: api.shootablePoints().length }),
    shootablePoints: (): { id: string; x: number; y: number; hitPx: number }[] => (api.level >= 14 && Math.abs(api.ride - api.level) < 2 ? [{ id: 'balloon', x: 1, y: 1, hitPx: 20 }] : []),
  }
  vi.stubGlobal('window', { __SC_TEST__: api })
  const frame = () => {
    const seconds = Math.min(frameMs / 1000, api.timerStepMax ?? Infinity) * api.timeScale
    api.frames++
    api.ride += seconds * (api.rideRate ?? 1)
    if (!api.holdLevelTime) api.level += seconds
  }
  let shown = 0
  const waitForTimeout = async (ms: number) => {
    vi.setSystemTime(Date.now() + ms)
    for (shown += ms; shown >= frameMs; shown -= frameMs) frame()
  }
  return {
    api,
    evaluate: async (fn: (arg: unknown) => unknown, arg?: unknown) => fn(arg),
    waitForTimeout,
    waitForFunction: async (fn: (arg: unknown) => unknown, arg: unknown, { timeout }: { timeout: number }) => {
      for (const start = Date.now(); !fn(arg); await waitForTimeout(frameMs))
        if (Date.now() - start > timeout) throw new Error('timeout')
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

describe('the play to the first enemy', () => {
  it.each([16, 700, 5000])('holds the level the moment one shows, at %i ms a frame (#3132)', async (frameMs) => {
    vi.useFakeTimers()
    const page = fakePage({ frameMs })
    await holdLevel(page)
    await page.waitForTimeout(120_000)
    await playToFirstEnemy(page)
    expect(page.api).toMatchObject({ holdLevelTime: true, rideRate: 0, timerStepMax: null })
    expect(page.api.level).toBeGreaterThanOrEqual(14)
    expect(page.api.level).toBeLessThanOrEqual(14.5)
    await page.waitForTimeout(120_000)
    expect(page.api.level).toBeLessThanOrEqual(14.5)
  })
})
