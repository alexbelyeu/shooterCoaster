import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGameStore } from '@/store/useGameStore'
import { fetchRideAhead } from './rideAhead'

const FILES = {
  ride: ['playScreens-1', 'engine-1'],
  worlds: { themePark: ['world-themePark-1', 'lawn-1'], desert: ['world-desert-1'] },
}

const fetched = vi.fn<(url: string) => Promise<Response>>()
const urls = () => fetched.mock.calls.map(([url]) => url)

beforeEach(() => {
  fetched.mockReset().mockImplementation(async () => new Response(''))
  vi.stubGlobal('fetch', fetched)
})
afterEach(() => {
  vi.unstubAllGlobals()
  useGameStore.setState({ dare: null })
})

describe('fetchRideAhead (#3018)', () => {
  it("fetches a new save's level 1: every ride's files, its world's and the loading screen's font", () => {
    fetchRideAhead(FILES)
    expect(urls()).toEqual([
      '/assets/playScreens-1.js',
      '/assets/engine-1.js',
      '/assets/world-themePark-1.js',
      '/assets/lawn-1.js',
      '/fonts/ultra-latin-400.woff2',
    ])
  })

  it("fetches a shared dare's world", () => {
    useGameStore.setState({ dare: { levelId: 'level2' } as never })
    fetchRideAhead(FILES)
    expect(urls()).toContain('/assets/world-desert-1.js')
    expect(urls()).not.toContain('/assets/world-themePark-1.js')
  })

  it("fetches nothing with the browser's data saver on", () => {
    vi.stubGlobal('navigator', { connection: { saveData: true } })
    fetchRideAhead(FILES)
    expect(urls()).toEqual([])
  })

  it('swallows a failed fetch', async () => {
    fetched.mockRejectedValue(new TypeError('Failed to fetch'))
    fetchRideAhead(FILES)
    // An unhandled rejection fails the run.
    await new Promise((done) => setTimeout(done))
    expect(fetched).toHaveBeenCalled()
  })

  it('is the first thing the level core runs', () => {
    expect(/^import .*$/m.exec(readFileSync('src/canvas/LevelScene.tsx', 'utf8'))?.[0]).toBe("import './rideAhead'")
  })
})
