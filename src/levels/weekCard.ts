/** The week's stamp card (#2625), as the ticket and the results show it (pure). `daily.ts` holds what the store saves of it. */
import { GUN_FINISHES } from '@/combat/gunFinish'
import { DAY_MS, FULL_CARD, dayNumber, dailyKey, weekNumber, type StampCard } from './daily'

export interface WeekBox {
  key: string
  state: 'stamped' | 'missed' | 'today' | 'ahead'
}

/** The seven boxes of `todayKey`'s week, Monday first. */
export function weekBoxes(card: StampCard, todayKey: string): WeekBox[] {
  const today = dayNumber(todayKey)
  const monday = weekNumber(today) * 7 - 3
  return Array.from({ length: FULL_CARD }, (_, i) => {
    const day = monday + i
    const key = dailyKey(new Date(day * DAY_MS))
    const state = card.days.includes(key) ? 'stamped' : day < today ? 'missed' : day === today ? 'today' : 'ahead'
    return { key, state }
  })
}

/** What the results say of the stamp a daily's finish just won, `before` it to `after`; null when it stamped nothing. */
export function stampLine(before: StampCard, after: StampCard): string | null {
  if (before === after) return null
  const count = after.days.length
  if (count === FULL_CARD) return `All seven stamped${before.best < FULL_CARD ? '! A gold stamp for your ticket, to keep.' : ', another full week.'}`
  const lastDay = dayNumber(after.days[count - 1])
  // Only when one more would be a new best, and never on a Sunday: its stamp ends the week.
  const next = after.best === count && weekNumber(lastDay + 1) === weekNumber(lastDay) && GUN_FINISHES.find((f) => f.stamps === count + 1)
  return `Stamped! ${count} of 7 this week.${next ? ` One more wins the ${next.name} gun finish.` : ''}`
}
