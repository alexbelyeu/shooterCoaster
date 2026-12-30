import { describe, expect, it } from 'vitest'
import { createRevealWait, REVEAL_FRAMES, REVEAL_MS, REVEAL_STALL_MS } from './revealWait.mjs'

/** When the wait gives up on a page drawing a frame every `frameMs` that never finishes its reveal. */
function givesUpAt(frameMs: number): number {
  const wait = createRevealWait({ frames: 100, now: 0 })
  for (let t = 0; ; t += 250) if (wait.over(100 + Math.floor(t / frameMs), t)) return t
}

describe('createRevealWait', () => {
  it('gives a slow runner the frames the reveal needs, past 30 s (#1203)', () => {
    expect(givesUpAt(2900)).toBeGreaterThan(13 * 2900)
  })

  it('still fails a reveal that never finishes: at 30 s on a quick machine, after its frames on a slow one', () => {
    expect(givesUpAt(16)).toBe(REVEAL_MS)
    expect(givesUpAt(1000)).toBe(REVEAL_MS)
    expect(givesUpAt(2900)).toBe(REVEAL_FRAMES * 2900)
  })

  it('gives a reveal whose screen came late its time from there (#3069)', () => {
    const wait = createRevealWait({ frames: 0, now: 0 })
    let t = 0
    while (!wait.over(Math.floor(t / 1000), t, t < 25_000 ? 'no screen' : '0 shown')) t += 250
    expect(t).toBe(25_000 + REVEAL_MS)
  })

  it('gives up on a page that stops drawing', () => {
    const wait = createRevealWait({ frames: 0, now: 0 })
    expect(wait.over(5, 10_000)).toBe(false)
    expect(wait.over(5, 10_000 + REVEAL_STALL_MS - 1)).toBe(false)
    expect(wait.over(5, 10_000 + REVEAL_STALL_MS)).toBe(true)
  })
})
