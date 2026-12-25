/**
 * Pass the gun (#2623): two to four people ride the same level, seed and look in turn on one device, and the best score wins.
 * The round lives in the run's `RunMode` alone, so leaving it drops it; none of it is saved.
 * `passSetup.ts` starts one: apart, as it loads with the menus, and a module both lazy chunks need lands in the startup JS.
 */
import type { StartRunOptions } from '@/store/useGameStore'
import type { RideVariant, RunMode } from '@/types/game'

export type PassRound = Extract<RunMode, { mode: 'pass' }>

export interface Standing {
  name: string
  score: number
  /** 1 for the winner; a tie shares its place and the next one down skips. */
  place: number
}

/** Who has the gun: the rider of the current turn, or between turns the one who is up. */
export const turnName = ({ names, order, scores }: PassRound) => names[order[scores.length]]

export const roundOver = ({ order, scores }: PassRound) => scores.length >= order.length

/** How the next turn starts: the last one's ride again, seed and look, with the best score so far to beat. */
export function nextTurn(round: PassRound, last: { runSeed: number; runVariant: RideVariant }): StartRunOptions {
  return { mode: { ...round, beat: Math.max(...round.scores) }, seed: last.runSeed, variant: last.runVariant, replay: true, from: 'results' }
}

/** Once more, last to shoot going first, on a new seed. */
export function roundAgain({ names, order }: PassRound, last: { runVariant: RideVariant }): StartRunOptions {
  return { mode: { mode: 'pass', names, order: [...order].reverse(), scores: [], beat: 0 }, variant: last.runVariant, replay: true, from: 'results' }
}

/** The scores so far, best first; a tie in the order they shot. */
export function standings({ names, order, scores }: PassRound): Standing[] {
  return scores
    .map((score, turn) => ({ name: names[order[turn]], score, place: 1 + scores.filter((s) => s > score).length }))
    .sort((a, b) => a.place - b.place)
}

const list = (names: readonly string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** Between turns: what the last shooter did, and whose score stands. */
export function toBeatLine(round: PassRound, format: (n: number) => string): string {
  const best = Math.max(...round.scores)
  const last = round.scores[round.scores.length - 1]
  if (best === 0) return 'Nothing on the board yet. One duck takes the lead.'
  const leaders = standings(round).filter((s) => s.place === 1)
  if (leaders.length > 1) return `${list(leaders.map((s) => s.name))} are level on ${format(best)}. Split them.`
  const shooter = round.names[round.order[round.scores.length - 1]]
  if (last === best) return `${shooter} shot ${format(best)}. That's the one to beat.`
  return `${shooter} shot ${format(last)}. ${leaders[0].name}'s ${format(best)} still stands.`
}

/** The showman calls the winner of a finished round. */
export function verdict(round: PassRound, format: (n: number) => string): { title: string; line: string } {
  const board = standings(round)
  const winners = board.filter((s) => s.place === 1)
  if (board[0].score === 0) return { title: 'Nobody Wins', line: 'Not one duck down. The prize stays on its hook.' }
  if (winners.length > 1) return { title: 'Dead Heat', line: `${list(winners.map((s) => s.name))} share the prize.` }
  return { title: `${board[0].name} Wins!`, line: `By ${format(board[0].score - board[1].score)}. Give that one the big bear.` }
}
