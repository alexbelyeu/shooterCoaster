/** Setting up a round of pass the gun (#2623): how many play and what they are called. The round's own rules are in `passGun.ts`. */
import { cycleLetter, DEFAULT_INITIALS } from '@/store/leaderboard'
import type { PassRound } from './passGun'

export const PLAYER_COUNTS = [2, 3, 4] as const

/** A round of `count`: the letters each player gave, or `Player 2`; a name already taken gets its player's number. */
export function newRound(count: number, letters: readonly string[]): PassRound {
  const names: string[] = []
  for (let i = 0; i < count; i++) {
    const own = letters[i] || `Player ${i + 1}`
    names.push(names.includes(own) ? `${own} ${i + 1}` : own)
  }
  return { mode: 'pass', names, order: names.map((_, i) => i), scores: [], beat: 0 }
}

/**
 * A name box's answer to an arrow (`PassSetup`, #2623), so a gamepad can write in it: Up / Down turn the letter at `slot`, starting an
 * empty box, Left / Right step through the letters. Null at either end and for any other key: focus moves on.
 */
export function nameArrow(letters: string, slot: number, key: string): { letters: string; slot: number } | null {
  const vertical = key === 'ArrowUp' || key === 'ArrowDown'
  if (!letters) return vertical ? { letters: DEFAULT_INITIALS, slot: 0 } : null
  const at = Math.min(slot, letters.length - 1)
  if (vertical) return { letters: cycleLetter(letters, at, key === 'ArrowUp' ? 1 : -1), slot: at }
  const to = key === 'ArrowLeft' ? at - 1 : key === 'ArrowRight' ? at + 1 : -1
  return letters[to] ? { letters, slot: to } : null
}
