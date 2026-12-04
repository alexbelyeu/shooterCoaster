import { describe, expect, it } from 'vitest'
import { gotoPage, isDroppedConnection } from './gotoPage.mjs'

const RESET = 'page.goto: net::ERR_CONNECTION_RESET at https://scoaster.com/?e2e=1\nCall log: …'

/** A page whose `goto` throws each of `failures` in turn, then succeeds. */
function fakePage(failures: string[]) {
  const calls: string[] = []
  return {
    calls,
    goto: async (url: string) => {
      calls.push(url)
      const failure = failures.shift()
      if (failure) throw new Error(failure)
      return { ok: true }
    },
  }
}

describe('isDroppedConnection', () => {
  it('matches a connection dropped before the response, nothing else', () => {
    expect(isDroppedConnection(RESET)).toBe(true)
    expect(isDroppedConnection('net::ERR_CONNECTION_CLOSED')).toBe(true)
    expect(isDroppedConnection('net::ERR_EMPTY_RESPONSE at https://scoaster.com/')).toBe(true)
    expect(isDroppedConnection('net::ERR_NAME_NOT_RESOLVED')).toBe(false)
    expect(isDroppedConnection('net::ERR_CONNECTION_TIMED_OUT')).toBe(false)
    expect(isDroppedConnection('page.goto: Timeout 30000ms exceeded.')).toBe(false)
  })
})

describe('gotoPage (#1483)', () => {
  const quiet = { waitMs: 0, log: () => {} }

  it('retries a dropped connection and clears what the failed attempt recorded', async () => {
    const page = fakePage([RESET])
    const errors = ['net::ERR_CONNECTION_RESET https://scoaster.com/?e2e=1']
    const logged: string[] = []
    const r = await gotoPage(page, 'https://scoaster.com/?e2e=1', { waitUntil: 'load' }, {
      ...quiet,
      log: (m: string) => logged.push(m),
      onRetry: () => { errors.length = 0 },
    })
    expect(r).toEqual({ ok: true })
    expect(page.calls).toHaveLength(2)
    expect(errors).toEqual([])
    expect(logged).toEqual(['goto https://scoaster.com/?e2e=1: net::ERR_CONNECTION_RESET, retrying (1/2)'])
  })

  it('fails a site that keeps dropping connections after the last attempt', async () => {
    const page = fakePage([RESET, RESET, RESET])
    await expect(gotoPage(page, 'https://scoaster.com/', {}, quiet)).rejects.toThrow('ERR_CONNECTION_RESET')
    expect(page.calls).toHaveLength(3)
  })

  it('fails any other error at once', async () => {
    const page = fakePage(['page.goto: Timeout 30000ms exceeded.'])
    await expect(gotoPage(page, 'https://scoaster.com/', {}, quiet)).rejects.toThrow('Timeout')
    expect(page.calls).toHaveLength(1)
  })
})
