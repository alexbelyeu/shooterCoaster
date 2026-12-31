import { afterEach, describe, expect, it, vi } from 'vitest'

/** Chromium's `MediaQueryList`: a read of `matches` after a change and before the next frame's report swallows the change event. */
function chromiumMedia() {
  let actual = false
  let seen = false
  const listeners = new Set<(e: { matches: boolean }) => void>()
  return {
    mql: {
      get matches() {
        return (seen = actual)
      },
      addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.delete(fn),
    },
    set: (on: boolean) => {
      actual = on
    },
    report: () => {
      if (seen === actual) return
      seen = actual
      for (const fn of listeners) fn({ matches: actual })
    },
  }
}

describe('the system setting', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('tells its subscribers of every change, however often a frame reads it (#3238)', async () => {
    const media = chromiumMedia()
    vi.stubGlobal('window', { matchMedia: () => media.mql })
    const { prefersReducedMotion } = await import('./reducedMotion')
    const told: boolean[] = []
    media.mql.addEventListener('change', () => told.push(prefersReducedMotion()))
    for (const on of [true, false]) {
      media.set(on)
      prefersReducedMotion() // a frame's read, ahead of the report
      media.report()
    }
    expect(told).toEqual([true, false])
  })
})
