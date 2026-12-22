/** The long chain's milestones (#2262): what the showman calls and the combo meter dresses up for. Pure, and worth no points. */

const MILESTONES = [25, 50, 75, 100] as const
const THEN_EVERY = 50

/** `combo:milestone`, sent by the store with the milestone's number as a link reaches or passes it. */
export const COMBO_MILESTONE_EVENT = 'combo:milestone'

/** The last milestone a chain of `count` has reached, 0 below the first. */
export function milestoneAt(count: number): number {
  const top = MILESTONES[MILESTONES.length - 1]
  if (count >= top) return top + Math.floor((count - top) / THEN_EVERY) * THEN_EVERY
  let reached = 0
  for (const m of MILESTONES) if (count >= m) reached = m
  return reached
}

/** The milestone a chain growing from `from` to `to` links reaches: the highest one if it jumps several, 0 for none. */
export function milestoneReached(from: number, to: number): number {
  const reached = milestoneAt(to)
  return reached > milestoneAt(from) ? reached : 0
}

/** How far the chain has dressed the meter up: 0 below 25, then a step per milestone to 4 from 100 on. */
export function milestoneRank(count: number): number {
  let rank = 0
  for (const m of MILESTONES) if (count >= m) rank++
  return rank
}

/** The showman's call. Short: it is read mid-ride on a phone. */
export function milestoneCall(milestone: number): string {
  switch (milestone) {
    case 25: return "That's 25!"
    case 50: return '50, folks!'
    case 75: return 'A hot 75!'
    case 100: return 'The full 100!'
    default: return `${milestone} and on!`
  }
}
