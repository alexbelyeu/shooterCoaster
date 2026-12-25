/** The week's stamp card (#2625), as the ticket and the results show it (pure). `daily.ts` holds what the store saves of it. */
import { finishWon } from '@/combat/gunFinish'
import { dayNumber, dailyKey, weekNumber, type StampCard } from './daily'

export const FULL_CARD = 7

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
    const key = dailyKey(new Date(day * 86_400_000))
    const state = card.days.includes(key) ? 'stamped' : day < today ? 'missed' : day === today ? 'today' : 'ahead'
    return { key, state }
  })
}

/** What the results say of the stamp a daily's finish just won, `before` it to `after`; null when it stamped nothing. */
export function stampLine(before: StampCard, after: StampCard): string | null {
  if (before === after) return null
  const count = after.days.length
  if (count === FULL_CARD) return before.best < FULL_CARD ? 'All seven stamped! A gold stamp for your ticket, to keep.' : 'All seven stamped, another full week.'
  const lastDay = Math.max(...after.days.map(dayNumber))
  const dayLeft = weekNumber(lastDay + 1) === weekNumber(lastDay) // Sunday's stamp ends the week: nothing more to win
  const next = dayLeft && finishWon({ stars: 0, stamps: after.best }, { stars: 0, stamps: count + 1 })
  return `Stamped! ${count} of 7 this week.${next ? ` One more wins the ${next.name} gun finish.` : ''}`
}
