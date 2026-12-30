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
    still: { ride: { seconds: 12 }, fight: fought ? { seconds: 6.42 } : null, fightThinShare: fought ? 0.51 : null },
    thin: { shareBeforeBoss: 0.27 },
  })

  it('sets the phone beside the desktop, and marks a run not made or a boss that never fought', () => {
    const table = figuresTable([
      { level: 'level1', runs: [run(0.04, 1.2), run(0.35, 9, false)] },
      { level: 'level10', runs: [run(0, 0), null] },
    ])
    expect(table.split('\n')).toEqual([
      'level    nothing shootable  longest gap    killed     central boss windows  chain losses  ≤1 target before the boss  same picture     in the fight  fight with ≤1 target',
      'level1   4% / 35%           1.2 s / 9.0 s  92% / 92%  9 of 11 / no fight    2 / 2         27% / 27%                  12.0 s / 12.0 s  6.4 s / none  51% / no fight',
      'level10  0% / -             0.0 s / -      92% / -    9 of 11 / -           2 / -         27% / -                    12.0 s / -       6.4 s / -     51% / -',
    ])
  })

  it("adds a weak player's ending, and only for a table that measured one (#3055)", () => {
    const ended = (boss: string, bossFramed: boolean) => ({ ...run(0.04, 1.2), ending: { emptySeconds: 1.52, boss, bossFramed, chainsLost: 1 } })
    const lastCells = (runs: Parameters<typeof figuresTable>[0][number]['runs']) => figuresTable([{ level: 'level5', runs }]).split('\n').map((line) => line.split(/ {2,}/).at(-1))
    expect(lastCells([ended('active', true), ended('active', false)])).toEqual(['ending: empty, boss, chains', '1.5 s, boss in, 1 lost / 1.5 s, boss OUT, 1 lost'])
    expect(lastCells([ended('done', false), ended('none', false)])[1]).toBe('1.5 s, boss beaten, 1 lost / 1.5 s, no boss, 1 lost')
    expect(lastCells([ended('active', true), null])[1]).toBe('1.5 s, boss in, 1 lost / -')
    expect(lastCells([{ ...run(0.04, 1.2), ending: null }])[0]).toBe('fight with ≤1 target')
  })

  it("leaves out the still-picture columns when no run measured them, as the nightly's phone report", () => {
    const { still: _still, thin: _thin, ...measured } = run(0.04, 1.2)
    const table = figuresTable([{ level: 'level1', runs: [measured] }])
    expect(table.split('\n')[0]).toMatch(/chain losses$/)
  })
})
