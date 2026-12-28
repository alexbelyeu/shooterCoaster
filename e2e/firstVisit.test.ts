import { describe, expect, it } from 'vitest'
import budgets from '../budgets.json'
import { firstRideProgramProblems, firstVisitParts, firstVisitProblems, firstVisitSummary } from './firstVisit.mjs'

const times = { titleMs: 1200, rideMs: 14000, killMs: 19000 }
const limits = { desktop: { titleMs: 2000, rideMs: 15000, killMs: 20000 }, phone: { killMs: 18000 } }

describe('firstVisitProblems', () => {
  it('passes a visit under, or exactly at, its limits', () => {
    expect(firstVisitProblems('desktop', times, limits)).toEqual([])
    expect(firstVisitProblems('desktop', { ...times, killMs: 20000 }, limits)).toEqual([])
  })

  it('fails each stage over its limit, naming the stage and the budget key', () => {
    expect(firstVisitProblems('desktop', { titleMs: 1200, rideMs: 15001, killMs: 20500 }, limits)).toEqual([
      'first visit (desktop): ride started at 15001 ms, over its 15000 ms limit (budgets.json firstVisit.desktop.rideMs)',
      'first visit (desktop): first kill at 20500 ms, over its 20000 ms limit (budgets.json firstVisit.desktop.killMs)',
    ])
  })

  it("holds a viewport to its own limits, and only the stages that have one", () => {
    expect(firstVisitProblems('phone', times, limits)).toEqual([
      'first visit (phone): first kill at 19000 ms, over its 18000 ms limit (budgets.json firstVisit.phone.killMs)',
    ])
  })

  it('only reports with no limit set', () => {
    expect(firstVisitProblems('desktop', { titleMs: 9e6, rideMs: 9e6, killMs: 9e6 }, undefined)).toEqual([])
  })

  it('fails the first stage never reached, limits or not', () => {
    expect(firstVisitProblems('phone', { titleMs: 1200, rideMs: null, killMs: null }, undefined)).toEqual(['first visit (phone) never reached "ride started"'])
    expect(firstVisitProblems('desktop', {}, limits)).toEqual(['first visit (desktop) never reached "title usable"'])
    expect(firstVisitProblems('desktop', { titleMs: 2500, rideMs: 14000 }, limits)).toEqual([
      'first visit (desktop): title usable at 2500 ms, over its 2000 ms limit (budgets.json firstVisit.desktop.titleMs)',
      'first visit (desktop) never reached "first kill"',
    ])
  })
})

describe("budgets.json's first-visit ceilings (#2295)", () => {
  for (const viewport of ['desktop', 'phone'] as const) {
    const ceilings = budgets.firstVisit[viewport]

    it(`${viewport}: passes a visit at its ceilings, fails each stage 1 ms over`, () => {
      expect(firstVisitProblems(viewport, ceilings, budgets.firstVisit)).toEqual([])
      for (const key of ['titleMs', 'rideMs', 'killMs'] as const) {
        const problems = firstVisitProblems(viewport, { ...ceilings, [key]: ceilings[key] + 1 }, budgets.firstVisit)
        expect(problems).toHaveLength(1)
        expect(problems[0]).toContain(`budgets.json firstVisit.${viewport}.${key}`)
      }
    })
  }

  const visit = (rideMs: number, buildSeconds?: number | null) =>
    firstVisitProblems('desktop', { ...budgets.firstVisit.desktop, rideMs }, budgets.firstVisit, buildSeconds)

  it('scales by a build over 50 s, naming the scaled limit, the budget key and the build (#2892)', () => {
    expect(visit(52124, 58)).toEqual([])
    expect(visit(60320, 58)).toEqual([])
    expect(visit(60321, 58)).toEqual([
      'first visit (desktop): ride started at 60321 ms, over its 60320 ms limit (budgets.json firstVisit.desktop.rideMs, scaled 1.16x for a 58 s build)',
    ])
  })

  it.each([undefined, null, 33, 50])('keeps the plain limit and message with a build of %s s', (buildSeconds) => {
    expect(visit(52000, buildSeconds)).toEqual([])
    expect(visit(52001, buildSeconds)).toEqual([
      'first visit (desktop): ride started at 52001 ms, over its 52000 ms limit (budgets.json firstVisit.desktop.rideMs)',
    ])
  })

  it('never scales past 2x', () => {
    expect(visit(104000, 500)).toEqual([])
    expect(visit(104001, 500)).toEqual([expect.stringContaining('over its 104000 ms limit')])
  })

  it('fails a stage never reached at any build time', () => {
    for (const buildSeconds of [null, 58, 500]) {
      expect(firstVisitProblems('desktop', { titleMs: 200, rideMs: null, killMs: null }, budgets.firstVisit, buildSeconds)).toEqual(['first visit (desktop) never reached "ride started"'])
    }
  })
})

const runLog = [
  { ms: 1500, phase: 'loading' },
  { ms: 6500, phase: 'intro' },
  { ms: 11000, phase: 'countdown' },
  { ms: 13900, phase: 'playing' },
]
const parts = { loadingMs: 5000, tourMs: 4500, countdownMs: 3000 }

describe('firstRideProgramProblems (#2558)', () => {
  it('passes at the limit, and fails past it or for a warm-up that never finished', () => {
    expect(firstRideProgramProblems(42, 42)).toEqual([])
    expect(firstRideProgramProblems(43, 42)).toEqual([expect.stringContaining('43 shader programs')])
    expect(firstRideProgramProblems(null, 42)).toHaveLength(1)
  })
})

describe('firstVisitParts', () => {
  it("splits PLAY to the ride's first frame at the phase changes", () => {
    expect(firstVisitParts(runLog, 14000)).toEqual(parts)
  })

  it('has no figure for a part the visit skipped or never finished', () => {
    expect(firstVisitParts(runLog.slice(0, 2), null)).toEqual({ loadingMs: 5000, tourMs: null, countdownMs: null })
    expect(firstVisitParts(runLog.slice(0, 3), null)).toEqual({ loadingMs: 5000, tourMs: 4500, countdownMs: null })
    expect(firstVisitParts([], null)).toEqual({ loadingMs: null, tourMs: null, countdownMs: null })
  })
})

describe('firstVisitSummary', () => {
  it('reads as one line, a missing stage or part as a dash', () => {
    expect(firstVisitSummary({ viewport: 'phone', times, parts, killLevelTime: 3.21 })).toBe('phone, from the link: title usable 1.2 s, ride started 14.0 s (loading 5.0 s, intro tour 4.5 s, countdown 3.0 s), first kill 19.0 s (3.2 s of level time)')
    expect(firstVisitSummary({ viewport: 'desktop', times: { titleMs: 1200 }, parts: { ...parts, tourMs: null, countdownMs: null }, killLevelTime: null })).toBe('desktop, from the link: title usable 1.2 s, ride started - (loading 5.0 s, intro tour -, countdown -), first kill - (- of level time)')
  })
})
