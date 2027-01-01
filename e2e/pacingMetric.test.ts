import { describe, expect, it } from 'vitest'
import { BOSS_FIGHT_SECONDS, arrivalGap, bossAim, bossAimSummary, bossEndingProblems, bossFraming, bossFramingProblems, bossScoreStill, bossStandingProblems, bossTail, bossTailProblems, bossTailSummary, bossChainGate, bossChainProblems, bossTrace, chainLosses, championFight, challengeBudget, challengeGate, challengeMetrics, challengeSummary, pacingBudgetProblems, pacingFingerprint, pacingGate, pacingMetrics, rideEnding, pacingSummary, pacingTimeline, samplingCutShort, scoreBySource, scoreBySummary, trickMetrics, trickSummary, cardMetrics } from './pacingMetric.mjs'
import { RUN_SECONDS, pacingTimes } from '@/levels/pacing'

/** One sample per `step` s from 0 to `end`, `targets(t)` on screen, track = t / end. */
function ride(end: number, targets: (t: number) => number, step = 0.5, flags: (t: number) => object = () => ({})) {
  const samples = []
  for (let t = 0; t < end; t += step) samples.push({ t, targets: targets(t), track: t / end, ...flags(t) })
  return samples
}

describe('pacingMetrics', () => {
  it('counts no empty time when a target is always on screen', () => {
    const m = pacingMetrics(ride(60, () => 2), 60)
    expect(m).toMatchObject({ runSeconds: 60, countedSeconds: 58, noTargetShare: 0, longestGapSeconds: 0, longestGap: null, gaps: [] })
  })

  it('measures the share of counted time with nothing on screen and the longest gap', () => {
    // Empty 10–17 s and 30–33 s.
    const m = pacingMetrics(ride(60, (t) => ((t >= 10 && t < 17) || (t >= 30 && t < 33) ? 0 : 1)), 60)
    expect(m.noTargetShare).toBeCloseTo(10 / 58, 3)
    expect(m.longestGap).toEqual({ start: 10, seconds: 7, track: 0.167 })
    expect(m.gaps.map((g: { start: number }) => g.start)).toEqual([10, 30])
  })

  it('leaves the first 2 s after GO out', () => {
    const m = pacingMetrics(ride(20, (t) => (t < 5 ? 0 : 1)), 20)
    expect(m.countedSeconds).toBe(18)
    expect(m.longestGap).toMatchObject({ start: 2, seconds: 3 })
  })

  it('splits a sample that straddles the end of the grace', () => {
    const m = pacingMetrics([{ t: 0, targets: 0, track: 0 }, { t: 1.5, targets: 0, track: 0.1 }, { t: 3, targets: 1, track: 0.2 }], 4)
    expect(m.countedSeconds).toBe(2)
    expect(m.longestGap).toMatchObject({ start: 2, seconds: 1, track: 0.1 })
  })

  it('leaves the boss tell out, and it ends a gap', () => {
    // Empty from 40 s to the end; the tell is 45–48 s.
    const m = pacingMetrics(ride(60, (t) => (t >= 40 ? 0 : 1), 0.5, (t) => ({ bossTell: t >= 45 && t < 48 })), 60)
    expect(m.countedSeconds).toBe(55)
    expect(m.gaps.map((g: { start: number; seconds: number }) => [g.start, g.seconds])).toEqual([[40, 5], [48, 12]])
    expect(m.longestGapSeconds).toBe(12)
  })

  it('shows the whole stretch round the tell as the boss arrives, and no other', () => {
    const tell = (t: number) => ({ bossTell: t >= 38 && t < 40 })
    expect(arrivalGap(ride(60, (t) => ((t >= 10 && t < 20) || (t >= 37.5 && t < 41) ? 0 : 1), 0.5, tell))).toEqual({ start: 37.5, seconds: 3.5 })
    expect(arrivalGap(ride(60, (t) => (t >= 10 && t < 20 ? 0 : 1), 0.5, tell))).toBeNull()
  })

  it('counts a wave tell like any other time', () => {
    const m = pacingMetrics(ride(20, (t) => (t >= 10 ? 0 : 1), 0.5, (t) => ({ waveTell: t >= 12 && t < 13 })), 20)
    expect(m.longestGapSeconds).toBe(10)
  })

  it('ends the last sample at the run end and lists only gaps of 1 s or more', () => {
    const m = pacingMetrics([
      { t: 0, targets: 1, track: 0 }, { t: 5, targets: 0, track: 0.1 }, { t: 5.5, targets: 1, track: 0.11 },
      { t: 9, targets: 0, track: 0.2 },
    ], 12)
    expect(m.longestGap).toMatchObject({ start: 9, seconds: 3 })
    expect(m.gaps).toHaveLength(1)
  })

  it('handles uneven frames (a slow frame stands for its whole step)', () => {
    const m = pacingMetrics([{ t: 0, targets: 1, track: 0 }, { t: 4, targets: 0, track: 0.3 }, { t: 4.25, targets: 0, track: 0.31 }, { t: 9, targets: 2, track: 0.6 }], 10)
    expect(m.longestGap).toMatchObject({ start: 4, seconds: 5 })
    expect(m.noTargetShare).toBeCloseTo(5 / 8, 3)
  })

  it('reports nothing for an empty sample list', () => {
    expect(pacingMetrics([], 60)).toMatchObject({ countedSeconds: 0, noTargetShare: 0, longestGap: null })
  })
})

describe('samplingCutShort', () => {
  it('flags sampling that stopped before the run ended', () => {
    expect(samplingCutShort([{ t: 0 }, { t: 40 }], 60, 0.25)).toBe(true)
    expect(samplingCutShort([{ t: 0 }, { t: 59.6 }], 60, 0.25)).toBe(false)
  })

  it('accepts a run a boss win ended early (#961)', () => {
    expect(samplingCutShort([{ t: 0, bossStage: 'active' }, { t: 51, bossStage: 'defeated' }], 60, 0.25)).toBe(false)
    expect(samplingCutShort([{ t: 0 }, { t: 51, bossStage: 'active' }], 60, 0.25)).toBe(true)
  })
})

describe('pacingFingerprint (#2527)', () => {
  const steps = (change: object = {}, at = 1) =>
    [0, 0.5, 1, 20, 20.5].map((t) => ({ t, score: t * 10, live: 3, targets: 2, track: t / 100, ids: ['a', 'b'], away: [500, 600], ...(t === at ? change : {}) }))

  it('prints one entry a step up to 20 s and one for each 5 s after, the same for the same run', () => {
    const line = pacingFingerprint(steps())
    expect(line.split(' ')).toHaveLength(5)
    expect(line).toMatch(/ 20\+#[0-9a-f]{4}$/)
    expect(line).toMatch(/^0:0\/3\/2#[0-9a-f]{4}@[0-9a-f]{4} 0\.5:5\//)
    expect(pacingFingerprint(steps())).toBe(line)
  })

  it('changes only the step where the runs part', () => {
    const base = pacingFingerprint(steps()).split(' ')
    for (const change of [{ score: 11 }, { ids: ['b', 'a'] }, { away: [500, 600.01] }, { track: 0.0101 }]) {
      const other = pacingFingerprint(steps(change)).split(' ')
      expect(other.map((e, i) => e !== base[i])).toEqual([false, false, true, false, false])
    }
    const late = pacingFingerprint(steps({ score: 206 }, 20.5)).split(' ')
    expect(late.map((e, i) => e !== base[i])).toEqual([false, false, false, false, true])
  })
})

describe('pacingTimeline', () => {
  it('has one row a level second with the fewest and most targets, the tell flags, the boss and the bunch', () => {
    const rows = pacingTimeline(ride(3, (t) => (t === 1.5 ? 0 : 3), 0.5, (t) => ({ waveTell: t === 2.5, bunch: t === 1.5 ? 4 : 1 })))
    expect(rows).toEqual([
      { t: 0, min: 3, max: 3, track: 0, waveTell: false, bossTell: false, boss: 'none', bossFramed: false, bunch: 1 },
      { t: 1, min: 0, max: 3, track: 0.333, waveTell: false, bossTell: false, boss: 'none', bossFramed: false, bunch: 4 },
      { t: 2, min: 3, max: 3, track: 0.667, waveTell: true, bossTell: false, boss: 'none', bossFramed: false, bunch: 1 },
    ])
  })

  it("records the second's last boss phase and standing weak points", () => {
    const snake = (hp: number, verdict: string) => ({ phase: 1, parts: [{ id: 'snake-6', hp, verdict }] })
    const rows = pacingTimeline(ride(1, () => 1, 0.5, (t) => ({ bossStage: 'active', boss: t === 0 ? snake(2, 'shootable') : snake(1, 'offscreen') })))
    expect(rows[0]).toMatchObject({ bossPhase: 1, bossParts: ['snake-6 1 offscreen'] })
  })
})

describe('cardMetrics', () => {
  const card = (t) => (t >= 2 && t < 4 ? 'Bats!' : t >= 4 && t < 5 ? 'Miners!' : t >= 40 ? 'The Wyrm!' : null)

  it('shares the time before the boss with a full-size card up, two cards in a row counted apart', () => {
    const samples = Array.from({ length: 90 }, (_, i) => ({ t: i * 0.5, card: card(i * 0.5) }))
    expect(cardMetrics(samples)).toEqual({ share: 0.079, longestSeconds: 2 })
  })
})

describe('bossTrace', () => {
  it('prints a line each time the phase or a weak point changes, none for repeats or steps with no boss', () => {
    const steps = [
      { t: 48, boss: { phase: 1, parts: [{ id: 'snake-6', hp: 2, verdict: 'shootable' }, { id: 'snake-7', hp: 1, verdict: 'retracted' }] } },
      { t: 48.5, boss: { phase: 1, parts: [{ id: 'snake-6', hp: 2, verdict: 'shootable' }, { id: 'snake-7', hp: 1, verdict: 'retracted' }] } },
      { t: 49, boss: { phase: 1, parts: [{ id: 'snake-6', hp: 1, verdict: 'offscreen' }] } },
      { t: 49.5 },
      { t: 50, boss: { phase: 2, parts: [] } },
    ]
    expect(bossTrace(steps)).toEqual([
      '48.0 s phase 1: snake-6 2 shootable, snake-7 1 retracted',
      '49.0 s phase 1: snake-6 1 offscreen',
      '50.0 s phase 2: none standing',
    ])
  })
})

describe('pacing summary and budget', () => {
  const m = pacingMetrics(ride(60, (t) => (t >= 31 && t < 38.5 ? 0 : 1)), 60)

  it('prints one line per level', () => {
    expect(pacingSummary('level2', m)).toBe('level2 pacing: no target 13% of 60 s, longest gap 7.5 s at 31 s (track 0.52)')
  })

  it('fails a level over its ceilings with a line that names the gap', () => {
    expect(pacingBudgetProblems('level2', m, { longestGapSeconds: 8, noTargetShare: 0.2 })).toEqual([])
    expect(pacingBudgetProblems('level2', m, { longestGapSeconds: 3, noTargetShare: 0.1 })).toEqual([
      'longest gap 7.5 s at 31.0 s (track 0.52) over budget 3 s',
      'no target 13% of the run over budget 10%',
    ])
    expect(pacingBudgetProblems('level9', m, undefined)).toEqual(['no pacing budget for level9 in budgets.json'])
  })
})

describe('bossAim (#1749)', () => {
  it('splits the fight where the open parts change and measures each window centred and shootable', () => {
    const samples = []
    for (let t = 40; t < 50; t += 0.5) {
      const tail = t >= 44 && t < 46
      samples.push({ t, bossStage: 'active', bossFramed: true, bossOpen: tail ? 'tail-0' : 'claw-l,claw-r', bossCentre: tail && t < 45 ? 0.9 : 0.3 })
    }
    const boss = bossFraming(samples, 50)
    const a = bossAim(samples, boss)
    expect(a?.windows.map((w) => [w.start, w.seconds, w.open, w.centralShare])).toEqual([
      [40, 4, 'claw-l,claw-r', 1],
      [44, 2, 'tail-0', 0.5],
      [46, 4, 'claw-l,claw-r', 1],
    ])
    expect(a?.mostlyCentral).toBe(2)
    expect(bossAimSummary(a!)).toBe('open part central 90% of the fight; 2 of 3 windows mostly central; worst 50% at 44.0 s (tail-0)')
  })

  it('counts a centred part only while the boss is shootable, and is null without a fight', () => {
    const samples = [0, 0.5, 1].map((t) => ({ t: 40 + t, bossStage: 'active', bossFramed: false, bossOpen: 'stinger', bossCentre: 0.1 }))
    expect(bossAim(samples, bossFraming(samples, 41.5))?.centralShare).toBe(0)
    expect(bossAim(samples, null)).toBeNull()
  })

  it('keeps the tallest the body stood in each window and the fight (#2005)', () => {
    const samples = [0, 0.5, 1, 1.5].map((t, i) => ({ t: 40 + t, bossStage: 'active', bossFramed: true, bossOpen: i < 2 ? 'fist-l' : 'chest', bossCentre: 0.2, bossPx: [120, 180, 260, 90][i] }))
    const a = bossAim(samples, bossFraming(samples, 42))
    expect(a?.windows.map((w) => w.largestPx)).toEqual([180, 260])
    expect(bossAimSummary(a!)).toBe('open part central 100% of the fight; 2 of 2 windows mostly central; worst 100% at 40.0 s (fist-l); largest 260 px tall')
  })
})

describe('bossFraming', () => {
  const fight = (framed: (t: number) => boolean, arrive = 40, end = 60) => {
    const samples = []
    for (let t = 0; t < end; t += 0.5) samples.push({ t, bossStage: t >= arrive ? 'active' : 'none', bossFramed: t >= arrive && framed(t) })
    return bossFraming(samples, end)
  }

  it('is null when the boss never fights', () => {
    expect(bossFraming([{ t: 0, bossStage: 'none' }], 60)).toBeNull()
  })

  it('counts the seconds a weak point was shootable from her arrival', () => {
    // Framed 2 s, then the ride turns away for the rest: the gym's Medusa (23 Nov).
    const m = fight((t) => t < 42)
    expect(m).toMatchObject({ arrivedAt: 40, fightSeconds: 20, framedSeconds: 2, framedShare: 0.1 })
    expect(m?.longestUnframed).toEqual({ start: 42, seconds: 18 })
    expect(bossFramingProblems(m, { bossFramedShare: 0.6 })[0]).toMatch(/shootable 2\.0 s of its 20 s fight \(10%, floor 60%\)/)
  })

  it('ends the fight at the boss\'s defeat, and the coda after it counts neither way', () => {
    const samples = []
    for (let t = 0; t < 60; t += 0.5) {
      const bossStage = t < 40 ? 'none' : t < 48 ? 'active' : 'defeated'
      samples.push({ t, targets: t < 40 ? 3 : t < 48 ? 2 : 0, track: t / 60, bossStage, bossFramed: bossStage === 'active' })
    }
    expect(bossFraming(samples, 60)).toMatchObject({ beatenAt: 48, fightSeconds: 8, framedShare: 1 })
    expect(pacingMetrics(samples, 60)).toMatchObject({ longestGapSeconds: 0, noTargetShare: 0 })
  })

  it('passes a fight the ride faces', () => {
    const m = fight((t) => t < 44 || t >= 46)
    expect(m?.framedShare).toBe(0.9)
    expect(bossFramingProblems(m, { bossFramedShare: 0.6 })).toEqual([])
    expect(bossFramingProblems(m, {})).toEqual([])
  })
})

describe('bossTail', () => {
  const run = (beatenAt: number | null, endsAt: number, live?: (t: number) => number) =>
    Array.from({ length: Math.round(endsAt * 2) }, (_, i) => {
      const t = i / 2
      return { t, targets: 1, track: t / 60, bossStage: beatenAt != null && t >= beatenAt ? 'defeated' : t >= 40 ? 'active' : 'none', ...(live ? { live: live(t) } : {}) }
    })

  it('measures the run from the defeat to its last moment, with the enemies alive then', () => {
    const tail = bossTail(run(44, 60, (t) => (t < 44 ? 20 : 9)), 0.5)
    expect(tail).toEqual({ beatenAt: 44, endedAt: 60, seconds: 16, encoreSeconds: 0, liveAtDefeat: 9, liveAtEnd: 9 })
    expect(bossTailSummary(tail)).toBe('run ends 16.0 s after it falls (44.0 s to 60.0 s), 9 alive at the defeat, 9 at the end')
  })

  it('is the hold alone when the boss win ends the run early, and leaves out counts the samples lack', () => {
    const tail = bossTail(run(51.5, 54.5), 0.5)
    expect(tail).toMatchObject({ seconds: 3, liveAtDefeat: null })
    expect(bossTailSummary(tail)).toBe('run ends 3.0 s after it falls (51.5 s to 54.5 s)')
  })

  it('leaves the encore out and says how long it lasted (#2686)', () => {
    const samples = run(51.5, 56.5).map((s: { t: number }) => ({ ...s, encore: s.t >= 51.5 && s.t < 55.5 ? 3 : null }))
    const tail = bossTail(samples, 0.5)
    expect(tail).toMatchObject({ seconds: 1, encoreSeconds: 4 })
    expect(bossTailSummary(tail)).toBe('run ends 1.0 s after it falls, a 4.0 s encore left out (51.5 s to 56.5 s)')
  })

  it('is null while the boss stands', () => {
    expect(bossTail(run(null, 60), 0.5)).toBeNull()
    expect(bossTailSummary(null)).toBe('boss never beaten')
  })

  it('fails a run that goes on past its afterBossSecondsMax, naming the level, the measured and the allowed seconds (#2010)', () => {
    const tail = bossTail(run(51.5, 56.5), 0.5)
    expect(bossTailProblems('level2', tail, { afterBossSecondsMax: 4.5 })).toEqual([
      'level2 run ends 5.0 s after the boss falls at 51.5 s, over its 4.5 s afterBossSecondsMax',
    ])
    expect(bossTailProblems('level2', tail, { afterBossSecondsMax: 5 })).toEqual([])
    expect(bossTailProblems('level2', tail, {})).toEqual([])
    expect(bossTailProblems('level2', null, { afterBossSecondsMax: 2 })).toEqual([])
    const samples = run(51.5, 56.5)
    const m = { ...pacingMetrics(samples, 60), bossTail: tail }
    expect(pacingBudgetProblems('level2', m, { longestGapSeconds: 60, noTargetShare: 1, afterBossSecondsMax: 3 })).toEqual([
      'level2 run ends 5.0 s after the boss falls at 51.5 s, over its 3 s afterBossSecondsMax',
    ])
  })

  it('fails a boss that arrived and never fell, naming the level, its arrival and its framed seconds (#2033)', () => {
    const samples = run(null, 60).map((s) => ({ ...s, bossFramed: s.t >= 40 && s.t < 52.5 }))
    expect(bossStandingProblems('level10', bossFraming(samples, 60))).toEqual([
      'level10 boss arrived at 40.0 s and never fell, shootable 12.5 s of its 20 s fight',
    ])
    expect(bossStandingProblems('level10', bossFraming(run(44, 60), 60))).toEqual([])
    // No boss fight (none today) passes.
    expect(bossStandingProblems('level10', bossFraming([{ t: 0, bossStage: 'none' }], 60))).toEqual([])
  })

  it('reaches the pacing line', () => {
    const samples = run(44, 60)
    const m = { ...pacingMetrics(samples, 60), boss: bossFraming(samples, 60), bossTail: bossTail(samples, 0.5) }
    expect(pacingSummary('level7', m)).toContain('(beaten at 44 s, run ends 16.0 s later)')
  })
})

describe('BOSS_FIGHT_SECONDS', () => {
  it('is the run left after the boss arrives (pacing.ts)', () => {
    expect(BOSS_FIGHT_SECONDS).toBe(RUN_SECONDS - pacingTimes().bossAt)
  })
})

describe('pacingGate', () => {
  it('fails every problem without knownOver, warns them all with it, and only the boss floor with knownOverOnly', () => {
    expect(pacingGate({}, ['gap'], ['boss'])).toEqual({ fail: ['gap', 'boss'], warn: [] })
    expect(pacingGate({ knownOver: '#1' }, ['gap'], ['boss'])).toEqual({ fail: [], warn: ['gap', 'boss'] })
    expect(pacingGate({ knownOver: '#1', knownOverOnly: 'boss' }, ['gap'], ['boss'])).toEqual({ fail: ['gap'], warn: ['boss'] })
  })

  it('warns a boss left standing under a knownOver, as it does the boss floor (#2033)', () => {
    const standing = bossStandingProblems('level10', { arrivedAt: 40, beatenAt: null, fightSeconds: 20, framedSeconds: 12.5 })
    expect(pacingGate({}, [], standing).fail).toEqual(standing)
    expect(pacingGate({ knownOver: '#2028', knownOverOnly: 'boss' }, [], standing)).toEqual({ fail: [], warn: standing })
  })
})

describe('challengeMetrics', () => {
  // Two samples a second for 20 s: a bunch of 5 from 10 s to 13 s, 1 otherwise.
  const samples = Array.from({ length: 40 }, (_, i) => ({ t: i / 2, bunch: i >= 20 && i < 28 ? 5 : i % 2 }))
  const run = { score: 900, maxScore: 1000, spawned: 50, killed: 40, basePoints: 700 }

  it('measures score and kill shares, bunching per second and the boss fight', () => {
    const c = challengeMetrics(samples, run, { arrivedAt: 40, beatenAt: 47.5 })
    expect(c).toMatchObject({ scoreShare: 0.9, baseScoreShare: 0.7, killShare: 0.8, bunchingMax: 5, longestBunch: { start: 10, seconds: 4 }, bossSeconds: 7.5 })
    // 16 of 20 seconds peak at 1: the 90th percentile second is in the bunch.
    expect(c.bunchingP90).toBe(5)
    expect(challengeMetrics(samples.slice(0, 20), run, null)).toMatchObject({ bunchingP90: 1, longestBunch: null, bossSeconds: null })
    expect(challengeMetrics(samples, run, { arrivedAt: 40, beatenAt: null }).bossSeconds).toBeNull()
  })

  it('gates on the level limits over the defaults, warning while knownOver', () => {
    const budgets = { challenge: { _default: { baseScoreShareMax: 0.6, bunchingP90Max: 2, bossSecondsMin: 12 }, level2: { knownOver: '#1059' }, level3: { baseScoreShareMax: 0.95 } } }
    const c = challengeMetrics(samples, run, { arrivedAt: 40, beatenAt: 47.5 })
    const { fail } = challengeGate(c, challengeBudget(budgets, 'level1'))
    expect(fail).toEqual(['base score 70% of max over 60%', 'bunching p90 5 in one aim-assist circle over 2', 'boss down in 7.5 s, under 12 s'])
    expect(challengeGate(c, challengeBudget(budgets, 'level2'))).toEqual({ fail: [], warn: fail })
    expect(challengeGate(c, challengeBudget(budgets, 'level3')).fail).toHaveLength(2)
    expect(challengeSummary(c)).toBe('score 90% of max (base 70%), killed 80% (40 of 50), bunching p90 5 (4+ for 4 s from 10 s), boss down in 7.5 s')
  })
})

describe('bossScoreStill (#2252)', () => {
  const run = (rows: [number, number | null][]) => rows.map(([score, bossHp], i) => ({ t: 40 + i / 2, score, bossHp }))

  it('times the hits that paid nothing, up to the last before the score moved', () => {
    const still = bossScoreStill(run([[100, 1], [100, 0.8], [100, 0.8], [100, 0.6], [150, 0.4]]), 0.5)
    expect(still).toEqual({ start: 40.5, seconds: 1.5, hitGap: 1 })
  })

  it('is 0 when every hit pays, and a lull with no hits is not a stall', () => {
    expect(bossScoreStill(run([[100, null], [100, 1], [110, 0.8], [110, 0.8], [110, 0.8], [120, 0.6]]), 0.5).seconds).toBe(0)
  })
})

describe('trickMetrics (#2459)', () => {
  const calls = [{ call: 'Long Shot!', at: 3 }, { call: 'Last Chance!', at: 5.5 }, { call: 'Long Shot!', at: 20 }]

  it('counts each call, its share of the score and the closest two', () => {
    expect(trickMetrics(3000, { kills: 600, tricks: 300 }, calls)).toEqual({ share: 0.1, kinds: { 'Long Shot!': 2, 'Last Chance!': 1 }, closest: 2.5 })
    expect(trickSummary(trickMetrics(3000, { tricks: 300 }, calls))).toBe('tricks: 10.0% of the score, 2 Long Shot!, 1 Last Chance!, at least 2.5 s apart')
  })

  it('has nothing to say of a run without one', () => {
    expect(trickSummary(trickMetrics(0, {}, []))).toBe('tricks: 0.0% of the score, none')
  })
})

describe('scoreBySource', () => {
  it('names every point when the sources add up to the score, largest first', () => {
    expect(scoreBySource(1300, { kills: 800, combo: 400, bonus: 118, bystanders: -18 })).toEqual([['kills', 800], ['combo', 400], ['bonus', 118], ['bystanders', -18]])
  })
  it('puts what no source tallied in `other`, so a missed or double-counted source shows (#2011)', () => {
    // A bonus tallied at its multiplier twice: the tally runs over the score and `other` goes negative.
    expect(scoreBySummary(4000, { kills: 3222, bonus: 3000 })).toBe('score 4000: kills 3222, bonus 3000, other -2222')
    expect(scoreBySummary(950, { kills: 900, 'kills mid-pop': 0 })).toBe('score 950: kills 900, other 50')
  })
})

describe('chainLosses / bossChainProblems (#2170)', () => {
  const step = (t: number, combo: number, bossStage = 'none', lapses = 0) => ({ t, combo, bossStage, lapses })

  it("fails level 1's review as it was: a 27-link chain lapsing mid-fight", () => {
    const samples = [step(43.9, 26, 'active'), step(44.0, 27, 'active'), step(44.3, 0, 'active', 1), step(44.6, 1, 'active', 1)]
    expect(chainLosses(samples)).toEqual([{ t: 44.3, chain: 27, bossStage: 'active', lapsed: true }])
    expect(bossChainProblems('level1', chainLosses(samples))).toEqual(['level1 lost a 27-link chain at 44.3 s with the boss active'])
  })

  it("passes a chain lost outside the fight, a 1× chain lost in it, a hazard's break and a chain that only climbs", () => {
    const samples = [
      step(30, 75, 'waiting'), step(30.9, 0, 'waiting', 1), step(41, 3, 'active', 1), step(41.5, 0, 'active', 2),
      step(42, 5, 'active', 2), step(43, 9, 'active', 2), step(43.1, 0, 'active', 2), step(50, 40, 'active', 2),
    ]
    expect(chainLosses(samples).map((l) => [l.bossStage, l.lapsed])).toEqual([['waiting', true], ['active', false]])
    expect(bossChainProblems('level4', chainLosses(samples))).toEqual([])
  })

  it('fails a chain that lapses after the defeat (#2253)', () => {
    const samples = [step(50, 118, 'active'), step(56.3, 0, 'defeated', 1), step(57, 6, 'done', 1), step(58, 0, 'done', 2)]
    expect(bossChainProblems('level1', chainLosses(samples))).toEqual([
      'level1 lost a 118-link chain at 56.3 s with the boss defeated', 'level1 lost a 6-link chain at 58.0 s with the boss done',
    ])
  })
})

describe('bossEndingProblems (#3024)', () => {
  const fight = (framed: (t: number) => boolean, stage = 'active') =>
    ride(60, () => 1, 0.1, (t) => ({ bossStage: t < 40 ? 'none' : stage, bossFramed: framed(t) }))

  it("fails level 1's beginner as it was: the blimp gone for the last 4 s, the chain lost", () => {
    const lost = [{ t: 53.2, chain: 39, bossStage: 'active', lapsed: true }]
    expect(bossEndingProblems('level1', fight((t) => t < 55.95), 60, lost)).toEqual([
      "level1's unbeaten boss is out of sight 4.0 s from 56.0 s", 'level1 lost a 39-link chain at 53.2 s with the boss active',
    ])
  })

  it('passes a boss held to the end, a blink behind an arch, a gap before the last seconds and one that fell', () => {
    expect(bossEndingProblems('level1', fight((t) => t < 56.35 || t > 56.65), 60, [])).toEqual([])
    expect(bossEndingProblems('level1', fight((t) => t < 45 || t > 50), 60, [])).toEqual([])
    expect(bossEndingProblems('level1', fight(() => false, 'defeated'), 60, [])).toEqual([])
  })
})

describe('rideEnding (#3055)', () => {
  const ending = (targets: (t: number) => number, framed: (t: number) => boolean, stage = 'active') =>
    ride(60, targets, 0.1, (t) => ({ bossStage: t < 40 ? 'none' : stage, bossFramed: framed(t) }))

  it('adds up the empty seconds of the last eight alone, and says whether the boss is there as the ride stops', () => {
    const empty = (t: number) => (t < 30 || (t > 53.95 && t < 54.95) || t > 58.45 ? 0 : 1)
    expect(rideEnding(ending(empty, (t) => t < 58.45), 60, [])).toEqual({ emptySeconds: 2.5, boss: 'active', bossFramed: false, chainsLost: 0 })
    expect(rideEnding(ending(() => 1, (t) => t > 50), 60, [])).toEqual({ emptySeconds: 0, boss: 'active', bossFramed: true, chainsLost: 0 })
  })

  it("counts the chains that lapsed in the fight, not one lost before it or broken by the boss's hazard", () => {
    const loss = (bossStage: string, lapsed: boolean) => ({ t: 50, chain: 20, bossStage, lapsed })
    expect(rideEnding(ending(() => 1, () => true), 60, [loss('none', true), loss('active', false), loss('active', true)]).chainsLost).toBe(1)
  })
})

describe('championFight (#2648)', () => {
  const at = (t: number | null, age: number, left: number, beaten = false) => ({ t, champion: { age, left, beaten } })

  it('says when it fell, or how much of it was left as it got away', () => {
    expect(championFight([at(20, -1, 1), at(21, 0, 1), at(25, 4, 0, true), at(26, 5, 0, true)])).toEqual({ from: 21, beatenAfter: 4, left: 0 })
    expect(championFight([at(21, 0, 1), at(29, 8, 0.4), at(null, 9, 0.4)])).toEqual({ from: 21, beatenAfter: null, left: 0.4 })
  })

  it('is null on a ride that never met one', () => {
    expect(championFight([at(20, -1, 1), { t: 21, champion: null }])).toBeNull()
  })
})

describe('bossChainGate (#2182)', () => {
  const problems = ['level4 lost a 7-link chain at 44.0 s with the boss active']
  it('fails a lost chain, and only warns under chainKnownOver until its issue lands', () => {
    expect(bossChainGate({ gapMax: 2 }, problems)).toEqual({ fail: problems, warn: [] })
    expect(bossChainGate({ chainKnownOver: '#2192' }, problems)).toEqual({ fail: [], warn: problems })
  })
})
