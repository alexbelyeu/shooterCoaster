import { describe, expect, it } from 'vitest'
import { EMPTY_CARD, stampDay } from './daily'
import { stampLine, weekBoxes } from './weekCard'

const stamped = (...days: string[]) => days.reduce(stampDay, EMPTY_CARD)
const WEEK = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']

describe('the stamp card (#2625)', () => {
  it('runs Monday to Sunday, over New Year too, and tells the four kinds of box apart', () => {
    const boxes = weekBoxes(stamped(WEEK[1], WEEK[4]), WEEK[5])
    expect(boxes.map((b) => b.key)).toEqual(WEEK)
    expect(boxes.map((b) => b.state)).toEqual(['missed', 'stamped', 'missed', 'missed', 'stamped', 'today', 'ahead'])
    expect(weekBoxes(EMPTY_CARD, WEEK[0])[0]).toEqual({ key: WEEK[0], state: 'today' })
    expect(weekBoxes(EMPTY_CARD, WEEK[6])[6]).toEqual({ key: WEEK[6], state: 'today' })
  })

  it('stamps a day once, starts a new card on Monday and keeps the best week', () => {
    const full = stamped(...WEEK)
    expect(full).toEqual({ days: WEEK, best: 7 })
    expect(stampDay(full, WEEK[3])).toBe(full)
    const monday = stampDay(full, '2027-01-04')
    expect(monday).toEqual({ days: ['2027-01-04'], best: 7 })
    expect(stampDay(monday, WEEK[6]), 'a Sunday run finished after a Monday one').toBe(monday)
  })

  it('forgives a missed day', () => {
    expect(stamped(WEEK[0], WEEK[2], WEEK[3], WEEK[5], WEEK[6]).best).toBe(5)
  })

  it('says on the results what the stamp came to, and nothing without one', () => {
    const line = (n: number, best = 0) => {
      const before = { ...stamped(...WEEK.slice(0, n - 1)), best: Math.max(best, n - 1) }
      return stampLine(before, stampDay(before, WEEK[n - 1]))
    }
    expect(line(1)).toBe('Stamped! 1 of 7 this week.')
    expect(line(4)).toBe('Stamped! 4 of 7 this week. One more wins the Stamp ink gun finish.')
    expect(line(4, 5)).toBe('Stamped! 4 of 7 this week.')
    expect(line(5)).toBe('Stamped! 5 of 7 this week.')
    expect(line(7)).toBe('All seven stamped! A gold stamp for your ticket, to keep.')
    expect(line(7, 7)).toBe('All seven stamped, another full week.')
    const thuToSun = stamped(WEEK[0], WEEK[1], WEEK[2], WEEK[3])
    expect(stampLine(thuToSun, stampDay(thuToSun, WEEK[6]))).toBe('Stamped! 5 of 7 this week.')
    const threeThenSunday = stamped(WEEK[0], WEEK[1], WEEK[2])
    expect(stampLine(threeThenSunday, stampDay(threeThenSunday, WEEK[6]))).toBe('Stamped! 4 of 7 this week.') // Sunday: no day left to earn one more
    const card = stamped(WEEK[0])
    expect(stampLine(card, card)).toBeNull()
  })
})
