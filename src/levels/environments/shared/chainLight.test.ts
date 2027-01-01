import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHAIN_LIGHT, stepChainLight, type ChainLight } from './chainLight.hot'
import { WORLD_CHUNKS } from '../worlds'
import type { BiomeType } from '@/types/level'

const light = (value = 0): ChainLight => ({ lit: { value }, at: [0, 10, 25, 50, 100] })
const FRAME = 1 / 60

/** `light` after `seconds` of a chain of `count`, frame by frame. */
function after(l: ChainLight, count: number, seconds: number): number {
  for (let t = 0; t < seconds; t += FRAME) stepChainLight(l, count, FRAME)
  return l.lit.value
}

describe('stepChainLight', () => {
  it('stays dark below the first milestone, then builds to each one', () => {
    const l = light()
    expect(after(l, 24, 5)).toBe(0)
    const levels = [25, 50, 75, 100].map((count) => after(l, count, CHAIN_LIGHT.riseS))
    expect(levels).toEqual([10, 25, 50, 100])
    expect(after(l, 180, 5)).toBe(100)
  })

  it('goes dark within a second of a break, in small steps', () => {
    const l = light(100)
    let last = 100
    for (let t = 0; t < 1; t += FRAME) {
      stepChainLight(l, 0, FRAME)
      expect(last - l.lit.value).toBeLessThan(3)
      last = l.lit.value
    }
    expect(last).toBe(0)
  })

  it('never overshoots on a slow frame', () => {
    const l = light()
    stepChainLight(l, 25, 10)
    expect(l.lit.value).toBe(10)
    stepChainLight(l, 0, 10)
    expect(l.lit.value).toBe(0)
  })
})

describe('stepChainLight while a test steps the level', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('moves by the level step alone, however many held frames follow and however long they take', async () => {
    const hook = { timerStep: 0.5 }
    vi.stubGlobal('window', { location: { search: '?e2e=1' }, __SC_TEST__: hook })
    vi.resetModules()
    await import('@/testing/e2eDefaults') // what `e2eHook.tsx` loads first
    const { stepChainLight: step } = await import('./chainLight.hot')
    const l = light()
    step(l, 100, FRAME)
    const lit = l.lit.value
    expect(lit).toBeCloseTo((100 * 0.5) / CHAIN_LIGHT.riseS)
    hook.timerStep = 0
    for (const frame of [FRAME, 0.2, 1]) step(l, 100, frame)
    expect(l.lit.value).toBe(lit)
  })
})

describe("the worlds' chain lights", () => {
  it.each(['desert', 'ocean', 'arctic', 'volcanic', 'gym', 'city', 'jungle', 'sky', 'mine'] satisfies BiomeType[])('%s grows at every milestone, from dark', async (biome) => {
    const { chainLight } = (await WORLD_CHUNKS[biome]()).world
    const at = chainLight!.at
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1] * 1.3)
    expect(chainLight!.lit.value).toBe(0)
  }, 30_000)
})
