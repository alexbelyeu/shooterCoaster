import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UNTIL_LIMITS, installPageUntil } from './pageUntil.mjs'

type Until = (what: string, find: () => unknown) => Promise<unknown>

const page = {
  frames: 0,
  __SC_TEST__: {
    get frames() { return page.frames },
    showstopper: false,
    stats: () => ({ phase: 'playing', timeScale: 0.35, combo: 50 }),
  },
  __SC_UNTIL__: undefined as unknown as (check: string) => Until,
}

/** Draws a frame every `frameMs`, for `forMs` or for good. */
function drawEvery(frameMs: number, forMs = Infinity) {
  const timer = setInterval(() => page.frames++, frameMs)
  if (forMs < Infinity) setTimeout(() => clearInterval(timer), forMs)
}

/** What a wait for something that never comes says as it gives up, and when. */
async function givesUp(): Promise<{ ms: number; message: string }> {
  const start = performance.now()
  const outcome = page.__SC_UNTIL__('HUD calls')('the call at 50', () => null).then(
    () => { throw new Error('the wait never gave up') },
    (e: Error) => ({ ms: performance.now() - start, message: e.message }),
  )
  await vi.advanceTimersByTimeAsync(200_000)
  return outcome
}

describe('__SC_UNTIL__', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] })
    page.frames = 0
    vi.stubGlobal('window', page)
    vi.stubGlobal('document', { querySelector: (sel: string) => (sel === '.hud-frenzy' ? {} : null) })
    installPageUntil(UNTIL_LIMITS)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('gives up on a call that never comes: after 15 s on a quick page, after its frames on a slow one', async () => {
    drawEvery(100)
    const quick = await givesUp()
    expect(quick.ms).toBeGreaterThanOrEqual(UNTIL_LIMITS.ms)
    expect(quick.ms).toBeLessThan(UNTIL_LIMITS.ms + 100)
    vi.clearAllTimers()
    drawEvery(2000)
    const slow = await givesUp()
    expect(slow.ms).toBeGreaterThan((UNTIL_LIMITS.frames - 1) * 2000)
    expect(slow.ms).toBeLessThan((UNTIL_LIMITS.frames + 1) * 2000)
  })

  it('waits out a stall longer than 15 s for the frame that draws the call (#3127)', async () => {
    const found = page.__SC_UNTIL__('HUD calls')('the call at 50', () => page.frames >= 2 && 'the call')
    setTimeout(() => drawEvery(500), 20_000)
    await vi.advanceTimersByTimeAsync(22_000)
    await expect(found).resolves.toBe('the call')
  })

  it('gives up on a page that stops drawing', async () => {
    drawEvery(500, 5000)
    const { ms } = await givesUp()
    expect(ms).toBeGreaterThanOrEqual(UNTIL_LIMITS.stallMs)
    expect(ms).toBeLessThan(5000 + UNTIL_LIMITS.stallMs + 500)
  })

  it('says what the page was doing', async () => {
    drawEvery(500)
    const { message } = await givesUp()
    expect(message).toMatch(/^HUD calls: timed out waiting for the call at 50 after 15\.\d s and 30 frames/)
    expect(message).toContain('timeScale 0.35')
    expect(message).toContain('up: .hud-frenzy)')
  })
})
