import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseTimeouts } from './studioHealthRules.cjs'

const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
const steps = ci.split(/\n {6}- /).slice(1).map((s) => s.split(/\n {0,4}\S/)[0].trim())
const isFirst = (s: string) => s === '*checkout' || /^(&checkout\s+)?id: checkout\n/.test(s)
const isAgain = (s: string) => s === '*checkout-again' || s.includes("if: steps.checkout.outcome == 'failure'")

describe('a stalled checkout in ci.yml (#3045)', () => {
  it('ends at its own limit and is followed by one second checkout', () => {
    for (const s of steps.filter((s) => s.includes('actions/checkout@'))) {
      expect(isFirst(s) || isAgain(s), s).toBe(true)
      expect(s).toContain('timeout-minutes: 2')
    }
    const firsts = steps.flatMap((s, i) => (isFirst(s) ? [i] : []))
    expect(firsts).toHaveLength(7)
    expect(steps.flatMap((s, i) => (isAgain(s) ? [i - 1] : []))).toEqual(firsts)
  })

  it('is the only failure a job carries on from', () => {
    expect(steps.filter((s) => s.includes('continue-on-error') && !isFirst(s))).toEqual([])
  })

  it('is not filed by studio-health when the second checkout recovered', () => {
    const limited = Object.keys(parseTimeouts(ci)).filter((k) => /check ?out/i.test(k))
    expect(limited.every((k) => k.endsWith(' / Check out again after a stall'))).toBe(true)
  })
})
