import { describe, expect, it } from 'vitest'
import { goldenSight, phoneGoldenProblem } from './goldenSight.mjs'

/** A review's timeline in 0.1 s steps from `spells` of [verdict, steps]. */
const ride = (...spells: [string | null, number][]) =>
  spells.flatMap(([golden, steps]) => Array.from({ length: steps }, () => golden)).map((golden, i) => ({ t: i / 10, golden }))

describe('goldenSight', () => {
  it('adds up the shootable steps and finds the longest stretch', () => {
    const samples = ride(['offscreen', 10], ['shootable', 13], ['occluded', 2], ['shootable', 12], ['offscreen', 5], [null, 3])
    expect(goldenSight(samples, 0.1)).toEqual({ total: 2.5, stretch: 1.3, from: 1, to: 3.6, left: true })
  })

  it('is null on a ride without a golden target (a Night Ride)', () => {
    expect(goldenSight(ride([null, 30]), 0.1)).toBeNull()
  })
})

describe('phoneGoldenProblem', () => {
  const problem = (...spells: [string | null, number][]) => phoneGoldenProblem(goldenSight(ride(...spells), 0.1))

  it('passes 2.5 s with 1.2 s in one stretch', () => {
    expect(problem(['shootable', 12], ['occluded', 1], ['shootable', 13], [null, 1])).toBeNull()
  })

  it('fails too little in all, one long enough only in pieces, and one never shootable', () => {
    expect(problem(['shootable', 24], [null, 1])).toContain('shootable 2.4 s')
    expect(problem(['shootable', 11], ['occluded', 1], ['shootable', 11], ['occluded', 1], ['shootable', 11], [null, 1])).toContain('1.1 s in one stretch')
    expect(problem(['occluded', 40], [null, 1])).toContain('shootable 0.0 s')
  })

  it('does not judge a review stopped while the target is out, nor a ride without one', () => {
    expect(problem(['shootable', 2])).toBeNull()
    expect(problem([null, 40])).toBeNull()
  })
})
