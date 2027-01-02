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
    cover: { enemies: { largest: fought ? { type: 'toucan', share: 0.5 } : null } },
    golden: { total: 3.44 },
    champion: { beatenAfter: 6.2, left: 0 },
  })

  it('sets the phone beside the desktop, and marks a run not made or a boss that never fought', () => {
    const table = figuresTable([
      { level: 'level1', runs: [run(0.04, 1.2), run(0.35, 9, false)] },
      { level: 'level10', runs: [run(0, 0), null] },
    ])
    expect(table.split('\n')).toEqual([
      'level    nothing shootable  longest gap    killed     central boss windows  chain losses  ≤1 target before the boss  same picture     in the fight  fight with ≤1 target  one enemy covers        golden target  champion',
      'level1   4% / 35%           1.2 s / 9.0 s  92% / 92%  9 of 11 / no fight    2 / 2         27% / 27%                  12.0 s / 12.0 s  6.4 s / none  51% / no fight        50% toucan / under 10%  3.4 s / 3.4 s  beaten / beaten',
      'level10  0% / -             0.0 s / -      92% / -    9 of 11 / -           2 / -         27% / -                    12.0 s / -       6.4 s / -     51% / -               50% toucan / -          3.4 s / -      beaten / -',
    ])
  })

  it("adds a weak player's ending, and only for a table that measured one (#3055)", () => {
    const ended = (boss: string, bossFramed: boolean) => ({ ...run(0.04, 1.2), ending: { emptySeconds: 1.52, boss, bossFramed, chainsLost: 1 } })
    const lastCells = (runs: Parameters<typeof figuresTable>[0][number]['runs']) => figuresTable([{ level: 'level5', runs }]).split('\n').map((line) => line.split(/ {2,}/).at(-1))
    expect(lastCells([ended('active', true), ended('active', false)])).toEqual(['ending: empty, boss, chains', '1.5 s, boss in, 1 lost / 1.5 s, boss OUT, 1 lost'])
    expect(lastCells([ended('done', false), ended('none', false)])[1]).toBe('1.5 s, boss beaten, 1 lost / 1.5 s, no boss, 1 lost')
    expect(lastCells([ended('active', true), null])[1]).toBe('1.5 s, boss in, 1 lost / -')
    expect(lastCells([{ ...run(0.04, 1.2), ending: null }])[0]).toBe('champion')
  })

  describe('with a row a seed (#3153)', () => {
    type Row = Parameters<typeof figuresTable>[0][number]
    const column = (name: string, rows: Row[]) => {
      const [head, ...lines] = figuresTable(rows).split('\n').map((line) => line.split(/ {2,}/))
      return lines.map((line) => line[head.indexOf(name)])
    }
    const rows = (...runs: Row['runs'][]): Row[] => runs.map((r, seed) => ({ level: 'level3', seed, runs: r }))

    it('names the seed, and marks the worst of each figure for each ride of a cell on its own', () => {
      const table = rows([run(0.04, 1.2), run(0.35, 2)], [run(0.1, 0.5), run(0.2, 9)])
      expect(column('seed', table)).toEqual(['0', '1'])
      expect(column('nothing shootable', table)).toEqual(['4% / 35%*', '10%* / 20%'])
      expect(column('longest gap', table)).toEqual(['1.2 s* / 2.0 s', '0.5 s / 9.0 s*'])
    })

    it('marks nothing where every seed reads the same, and every seed that reads as the worst', () => {
      expect(column('nothing shootable', rows([run(0.041, 1)], [run(0.042, 1)]))).toEqual(['4%', '4%'])
      expect(column('nothing shootable', rows([run(0.041, 1)], [run(0.042, 1)], [run(0, 1)]))).toEqual(['4%*', '4%*', '0%'])
    })

    it('marks nothing where the figures are as good as each other though they read apart', () => {
      const all = (windows: number) => [{ ...run(0, 0), bossAim: { mostlyCentral: windows, windows: Array(windows).fill({}) } }]
      expect(column('central boss windows', rows(all(4), all(3)))).toEqual(['4 of 4', '3 of 3'])
    })

    it('knows which way each figure is bad', () => {
      const other = {
        ...run(0, 0), challenge: { killShare: 0.5 }, bossAim: { mostlyCentral: 2, windows: Array(4).fill({}) }, chainLosses: [],
        golden: { total: 1 }, champion: { beatenAfter: null, left: 0.23 },
      }
      const table = rows([run(0, 0)], [other])
      expect(column('killed', table)).toEqual(['92%', '50%*'])
      expect(column('central boss windows', table)).toEqual(['9 of 11', '2 of 4*'])
      expect(column('chain losses', table)).toEqual(['2*', '0'])
      expect(column('golden target', table)).toEqual(['3.4 s', '1.0 s*'])
      expect(column('champion', table)).toEqual(['beaten', 'away, 23% left*'])
    })

    it('takes a boss that never fought and a golden target never out as the worst, and a ride not made or a world without a champion as neither', () => {
      const table = rows([run(0, 0), null], [{ ...run(0, 0, false), golden: null, champion: null }, run(0, 0)])
      expect(column('central boss windows', table)).toEqual(['9 of 11 / -', 'no fight* / 9 of 11'])
      expect(column('golden target', table)).toEqual(['3.4 s / -', 'not out* / 3.4 s'])
      expect(column('champion', table)).toEqual(['beaten / -', 'none / beaten'])
    })

    it('judges each level against its own seeds', () => {
      const table = [...rows([run(0.1, 0)], [run(0.2, 0)]), { level: 'level4', seed: 0, runs: [run(0.9, 0)] }]
      expect(column('nothing shootable', table)).toEqual(['10%', '20%*', '90%'])
    })
  })

  it("leaves out the still-picture columns when no run measured them, as the nightly's phone report", () => {
    const { still: _still, thin: _thin, golden: _golden, champion: _champion, ...measured } = run(0.04, 1.2)
    const table = figuresTable([{ level: 'level1', runs: [measured] }])
    expect(table.split('\n')[0]).toMatch(/chain losses$/)
  })
})
