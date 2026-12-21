import { describe, expect, it } from 'vitest'
import { firstVisitProblems, firstVisitSummary } from './firstVisit.mjs'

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

describe('firstVisitSummary', () => {
  it('reads as one line, a missing stage as a dash', () => {
    expect(firstVisitSummary({ viewport: 'phone', times, killLevelTime: 3.21 })).toBe('phone, from the link: title usable 1.2 s, ride started 14.0 s, first kill 19.0 s (3.2 s of level time)')
    expect(firstVisitSummary({ viewport: 'desktop', times: { titleMs: 1200 }, killLevelTime: null })).toBe('desktop, from the link: title usable 1.2 s, ride started -, first kill - (- of level time)')
  })
})
