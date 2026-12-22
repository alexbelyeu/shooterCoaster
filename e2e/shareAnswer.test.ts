import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyProblems, watchAnswer } from './shareAnswer.mjs'

const COPIED = { ok: true, label: 'Copied!' }

/** A page whose wait times out; `late` is what its answer turns out to be once it is free to say. */
function timedOutPage(late: typeof COPIED | null) {
  const window: { __SC_SHARE_ANSWER__?: Record<string, unknown> } = {}
  vi.stubGlobal('window', window)
  vi.stubGlobal('document', { querySelector: () => null })
  return {
    evaluate: async (fn: (arg: string) => unknown, arg: string) => fn(arg),
    waitForFunction: async () => {
      window.__SC_SHARE_ANSWER__!.copy = late
      throw new Error('Timeout 10000ms exceeded')
    },
  }
}

describe('watchAnswer', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('takes an answer that landed while the page was too busy for the wait to see it (#1203)', async () => {
    const wait = await watchAnswer(timedOutPage(COPIED), 'copy')
    expect(copyProblems('Copy link', await wait(10000), 10000, 'x', 'x')).toEqual([])
  })

  it('still reports a click that was never answered', async () => {
    const wait = await watchAnswer(timedOutPage(null), 'copy')
    expect(copyProblems('Copy link', await wait(10000), 10000, 'x', 'x')).toEqual(['Copy link: the click got no answer in 10 s (clipboard right)'])
  })

  it('still reports a late answer that says the copy failed', async () => {
    const wait = await watchAnswer(timedOutPage({ ok: false, label: "Couldn't copy" }), 'copy')
    expect(copyProblems('Copy link', await wait(10000), 10000)).toHaveLength(1)
  })
})
