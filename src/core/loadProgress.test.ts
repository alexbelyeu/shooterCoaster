import { beforeEach, describe, expect, it } from 'vitest'
import { beatLoad, loadFraction, loadMoves, loadStage, pendingStage, reportLoad, resetLoad, skipStage, unloadLevel } from './loadProgress'

describe('loadProgress', () => {
  beforeEach(() => resetLoad('level1'))

  it('fills the bar from 0 to 1 as every stage completes', () => {
    expect(loadFraction()).toBe(0)
    reportLoad('level1', 'chunk', 1)
    reportLoad('level1', 'scene', 1)
    reportLoad('level1', 'shaders', 0.5)
    const part = loadFraction()
    expect(part).toBeGreaterThan(0)
    expect(part).toBeLessThan(1)
    reportLoad('level1', 'shaders', 1)
    reportLoad('level1', 'audio', 1)
    expect(loadFraction()).toBeCloseTo(1, 10)
  })

  it('never goes back, clamps, and drops another level\'s reports', () => {
    reportLoad('level1', 'shaders', 0.6)
    reportLoad('level1', 'shaders', 0.3)
    expect(loadStage('shaders')).toBe(0.6)
    reportLoad('level1', 'chunk', 7)
    expect(loadStage('chunk')).toBe(1)
    reportLoad('level2', 'audio', 1)
    expect(loadStage('audio')).toBe(0)
  })

  it('zeroes the loading level\'s stages when its scene unmounts, never another level\'s', () => {
    reportLoad('level1', 'scene', 1)
    unloadLevel('level2')
    expect(loadStage('scene')).toBe(1)
    unloadLevel('level1')
    expect(loadFraction()).toBe(0)
    reportLoad('level1', 'scene', 1)
    expect(loadStage('scene')).toBe(1)
  })

  it('moves on a stage going forward or a beat of the loading level, and on nothing else', () => {
    const from = loadMoves()
    reportLoad('level1', 'shaders', 0.5)
    beatLoad('level1')
    expect(loadMoves()).toBe(from + 2)
    reportLoad('level1', 'shaders', 0.5)
    reportLoad('level2', 'shaders', 1)
    beatLoad('level2')
    expect(loadMoves()).toBe(from + 2)
  })

  it('waits on the first stage not done, less the skipped one', () => {
    for (const stage of ['chunk', 'scene', 'shaders', 'audio'] as const) {
      expect(pendingStage(false)).toBe(stage)
      if (stage !== 'audio') reportLoad('level1', stage, 1)
    }
    skipStage('audio')
    expect(pendingStage(true)).toBeNull()
    skipStage(undefined)
    expect(pendingStage(true)).toBe('audio')
  })

  it('still waits on the shaders with every stage done until the scene is ready', () => {
    for (const stage of ['chunk', 'scene', 'shaders', 'audio'] as const) reportLoad('level1', stage, 1)
    expect(pendingStage(false)).toBe('shaders')
    expect(pendingStage(true)).toBeNull()
  })

  it('a new level skips nothing until told to', () => {
    skipStage('audio')
    resetLoad('level2')
    for (const stage of ['chunk', 'scene', 'shaders'] as const) reportLoad('level2', stage, 1)
    expect(pendingStage(true)).toBe('audio')
  })

  it('counts a skipped stage as done', () => {
    reportLoad('level1', 'chunk', 1)
    reportLoad('level1', 'scene', 1)
    reportLoad('level1', 'shaders', 1)
    expect(loadFraction()).toBeLessThan(1)
    skipStage('audio')
    expect(loadFraction()).toBeCloseTo(1, 10)
  })

  it('starts a new level from nothing', () => {
    reportLoad('level1', 'chunk', 1)
    resetLoad('level2')
    expect(loadFraction()).toBe(0)
  })
})
