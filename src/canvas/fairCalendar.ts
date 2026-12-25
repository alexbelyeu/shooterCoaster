/** The fair's calendar (#2653): what the title park wears on a few dates a year, by the player's own clock. Pure, for Node tests. */
import { isE2E } from '@/testing/e2eState'

export interface Dressing {
  /** The showman's line under the logo, true on every day of the dressing. */
  line: string
  /** Balloons, tents, flags, bunting and bulbs, in turn. */
  colors: readonly string[]
  /** The park after sundown instead of the golden hour. */
  night?: boolean
  fireworks?: boolean
}

/** First and last day as month * 100 + day; a first day after the last runs over the year's turn. */
const CALENDAR: readonly (readonly [first: number, last: number, Dressing])[] = [
  [1231, 101, {
    line: 'Old year out, new year in. Look up!',
    colors: ['#ffc93c', '#fff3d6', '#5a8cff'],
    night: true,
    fireworks: true,
  }],
  [212, 214, {
    line: "Somebody's sweet on you. Aim true.",
    colors: ['#e8203c', '#ff8fb4', '#fff0f2'],
  }],
  [320, 322, {
    line: 'Fresh paint on the flags. Hands off.',
    colors: ['#ffe066', '#8fdc7a', '#ff9ec7', '#9ad4ff'],
  }],
  [1029, 1031, {
    line: 'Hands in the car. Something bites.',
    colors: ['#ff7a1a', '#9a4ae8', '#9fd82e'],
    night: true,
  }],
  [1220, 1226, {
    line: "We've lit every lamp we own.",
    colors: ['#e8f4ff', '#6fb8f0', '#ffd98a'],
    night: true,
  }],
]

export function dressingFor(date: Date): Dressing | null {
  const day = (date.getMonth() + 1) * 100 + date.getDate()
  const entry = CALENDAR.find(([first, last]) => (first <= last ? day >= first && day <= last : day >= first || day <= last))
  return entry?.[2] ?? null
}

/** Today's. A `?e2e=1` page is an ordinary day unless `&fair=YYYY-MM-DD` names one, so no check depends on the date it runs. */
export function todaysDressing(): Dressing | null {
  if (!isE2E) return dressingFor(new Date())
  const day = new URLSearchParams(window.location.search).get('fair')
  return day ? dressingFor(new Date(`${day}T12:00`)) : null
}
