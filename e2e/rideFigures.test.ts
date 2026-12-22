import { describe, expect, it } from 'vitest'
import { bossAimSample, figuresTable } from './rideFigures.mjs'

describe('bossAimSample', () => {
  const part = (id: string, open: boolean, onScreen: boolean, ndcX: number, ndcY: number) => ({ id, open, onScreen, ndcX, ndcY })

  it('names the open weak points and measures the nearest one on screen on its larger axis', () => {
    expect(bossAimSample([part('eye', true, true, 0.1, -0.5), part('tail', true, true, 0.9, 0), part('shut', false, true, 0, 0)])).toEqual({ bossOpen: 'eye,tail', bossCentre: 0.5 })
  })

  it('has no centre when no open weak point is on screen', () => {
    expect(bossAimSample([part('eye', true, false, 0, 0)])).toEqual({ bossOpen: 'eye', bossCentre: null })
    expect(bossAimSample([])).toEqual({ bossOpen: '', bossCentre: null })
  })
})

describe('figuresTable', () => {
  const run = (noTargetShare: number, longestGapSeconds: number, fought = true) => ({
    noTargetShare,
    longestGapSeconds,
    challenge: { killShare: 0.915 },
    bossAim: fought ? { mostlyCentral: 9, windows: Array(11).fill({}) } : null,
    chainLosses: [{}, {}],
  })

  it('sets the phone beside the desktop, and marks a run not made or a boss that never fought', () => {
    const table = figuresTable([
      { level: 'level1', runs: [run(0.04, 1.2), run(0.35, 9, false)] },
      { level: 'level10', runs: [run(0, 0), null] },
    ])
    expect(table.split('\n')).toEqual([
      'level    nothing shootable  longest gap    killed     central boss windows  chain losses',
      'level1   4% / 35%           1.2 s / 9.0 s  92% / 92%  9 of 11 / no fight    2 / 2',
      'level10  0% / -             0.0 s / -      92% / -    9 of 11 / -           2 / -',
    ])
  })
})
