import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BIOME_TYPES } from '../src/types/level'
import { checkChunkBudgets, recorderFailures, worldBudgets, worldOf } from './bundleBudgets.mjs'

const budgets = { worldChunkGzipKB: { _comment: 'x', gym: 40, themePark: 12 }, sharedJsGzipKB: 100 }
const KB = 1024

describe('bundle budgets per chunk (#1509)', () => {
  it('a world chunk is world-<biome>-<hash>.js; anything else is shared', () => {
    expect(worldOf('world-gym-CVhqGFSF.js')).toBe('gym')
    expect(worldOf('world-themePark-DHxd4E6O.js')).toBe('themePark')
    expect(worldOf('world-mine-BuW-n9Tg.js')).toBe('mine')
    for (const shared of ['LevelScene-C5p225hW.js', 'index-CNavlL-d.js', 'synth-bcDHo6e8.js', 'worldMap-AbCdEf12.js', 'playScreens-D9nWvT-W.js']) {
      expect(worldOf(shared)).toBeNull()
    }
  })

  it('passes worlds and shared JS under budget, one line each', () => {
    const { lines, failures, sharedGz } = checkChunkBudgets(
      [
        { file: 'world-gym-CVhqGFSF.js', gz: 39 * KB },
        { file: 'world-themePark-DHxd4E6O.js', gz: 11 * KB },
        { file: 'index-CNavlL-d.js', gz: 80 * KB },
        { file: 'LevelScene-C5p225hW.js', gz: 10 * KB },
      ],
      budgets,
    )
    expect(failures).toEqual([])
    expect(sharedGz).toBe(90 * KB)
    expect(lines).toEqual([
      'world-gym 39.0 KB gz (budget 40)',
      'world-themePark 11.0 KB gz (budget 12)',
      "Shared JS 90.0 KB gz (budget 100): every chunk a player can download but the worlds'",
    ])
  })

  it('fails a world over its own budget, naming it, its size, budget and how far over; the other world still passes', () => {
    const { failures } = checkChunkBudgets(
      [
        { file: 'world-gym-CVhqGFSF.js', gz: 41.5 * KB },
        { file: 'world-themePark-DHxd4E6O.js', gz: 11 * KB },
      ],
      budgets,
    )
    expect(failures).toEqual(['world-gym 41.5 KB gz, budget 40 KB: 1.5 KB over'])
  })

  it('counts a new lazy chunk as shared, and fails shared JS over its budget', () => {
    const { failures } = checkChunkBudgets(
      [
        { file: 'world-gym-CVhqGFSF.js', gz: 39 * KB },
        { file: 'world-themePark-DHxd4E6O.js', gz: 11 * KB },
        { file: 'index-CNavlL-d.js', gz: 99 * KB },
        { file: 'newScreen-AbCdEf12.js', gz: 2 * KB },
      ],
      budgets,
    )
    expect(failures).toEqual([expect.stringMatching(/^shared JS 101\.0 KB gz, budget 100 KB: 1\.0 KB over/)])
  })

  it('fails a world chunk with no budget and a budget with no chunk', () => {
    const { failures } = checkChunkBudgets(
      [
        { file: 'world-gym-CVhqGFSF.js', gz: 39 * KB },
        { file: 'world-moon-AbCdEf12.js', gz: 5 * KB },
      ],
      budgets,
    )
    expect(failures).toEqual([
      expect.stringMatching(/^world-moon has no budget/),
      expect.stringMatching(/^worldChunkGzipKB\.themePark has no world-themePark-\*\.js chunk/),
    ])
  })

  it('budgets.json holds every registered world, shared JS, and a total that is their sum', () => {
    const real = JSON.parse(readFileSync('budgets.json', 'utf8'))
    const worlds = worldBudgets(real)
    expect(Object.keys(worlds).sort()).toEqual([...BIOME_TYPES].sort())
    expect(Object.values(worlds).every((kb) => typeof kb === 'number' && kb > 0)).toBe(true)
    expect(real.sharedJsGzipKB).toBeGreaterThan(0)
    const sum = Object.values(worlds).reduce((a: number, b) => a + (b as number), 0) + real.sharedJsGzipKB
    expect(real.jsTotalGzipKB).toBe(sum)
  })
})

describe('the ?perf=1 recorder chunk (#3214)', () => {
  const recorder = 'startPerfRecorder-DulXNlaF.js'
  const lazy = {
    file: 'index-BVG-bd8B.js',
    text: `const d=["assets/${recorder}"];import{u}from"./r3f-DJZSnZoU.js";_(()=>import("./${recorder}").then(e=>e.vV),d([10]))`,
  }

  it('passes while players only reach it with import()', () => {
    expect(recorderFailures([lazy.file], [lazy])).toEqual([])
  })

  it('fails when index.html loads it', () => {
    expect(recorderFailures([lazy.file, recorder], [lazy])).toEqual([`index.html loads the ?perf=1 recorder: ${recorder}`])
  })

  it.each([`import{a as b}from"./${recorder}";`, `import"./${recorder}";`, `export{a}from"./${recorder}";`, `import { a } from './${recorder}'`])('fails when a chunk imports it statically: %s', (text) => {
    expect(recorderFailures([lazy.file], [lazy, { file: 'LevelScene-B5wm7xth.js', text }])).toEqual([
      expect.stringMatching(/^LevelScene-B5wm7xth\.js imports the \?perf=1 recorder statically/),
    ])
  })
})
