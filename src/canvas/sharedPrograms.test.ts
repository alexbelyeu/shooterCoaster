import type { WebGLRenderer } from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadWorld, WORLD_CHUNKS } from '@/levels/environments/worlds'
import { buildSharedPrograms } from './sharedPrograms'

vi.mock('@/core/whenIdle', () => ({ whenIdle: (task: () => void) => task() }))

const real = { ...WORLD_CHUNKS }
afterEach(() => void Object.assign(WORLD_CHUNKS, real))

/** Never reached: the ride's chunk fails before anything is built. */
const gl = {} as WebGLRenderer

describe("the title's fetch of the next world (#2578)", () => {
  it('forgets a failure, so PLAY asks for the chunk again', async () => {
    const chunk = vi.fn(() => Promise.reject(new Error('offline')))
    WORLD_CHUNKS.desert = chunk
    buildSharedPrograms(gl, 'level2', () => {})
    await expect(loadWorld('desert')).rejects.toThrow('offline')
    await vi.waitFor(() => {
      loadWorld('desert').catch(() => {})
      expect(chunk).toHaveBeenCalledTimes(2)
    })
  })

  it('leaves the failure to the level that is waiting on it once PLAY is pressed', async () => {
    const chunk = vi.fn(() => Promise.reject(new Error('offline')))
    WORLD_CHUNKS.ocean = chunk
    const cancel = buildSharedPrograms(gl, 'level3', () => {})
    const waiting = loadWorld('ocean')
    cancel()
    await expect(waiting).rejects.toThrow('offline')
    await new Promise((r) => setTimeout(r))
    expect(loadWorld('ocean')).toBe(waiting)
    expect(chunk).toHaveBeenCalledTimes(1)
  })
})
