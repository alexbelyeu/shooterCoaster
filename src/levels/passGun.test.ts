import { describe, expect, it } from 'vitest'
import { nextTurn, roundAgain, roundOver, standings, toBeatLine, turnName, verdict, type PassRound } from './passGun'
import { nameArrow, newRound } from './passSetup'

const fmt = new Intl.NumberFormat('en-US').format
const LAST = { runSeed: 4242, runVariant: 'night' } as const
const shot = (scores: number[], names = ['ACE', 'BOB', 'CAT', 'DOT'], order = names.map((_, i) => i)): PassRound => ({ mode: 'pass', names, order, scores, beat: 0 })

describe('passGun', () => {
  it('names the players by their letters, by number when skipped, and tells two of a name apart', () => {
    expect(newRound(3, ['ACE', '', 'ACE', 'DOT']).names).toEqual(['ACE', 'Player 2', 'ACE 3'])
  })

  it('takes the turns in order and ends after the last', () => {
    const round = newRound(2, ['ACE', 'BOB'])
    expect(turnName(round)).toBe('ACE')
    expect(turnName({ ...round, scores: [10] })).toBe('BOB')
    expect([[], [10], [10, 20]].map((scores) => roundOver({ ...round, scores }))).toEqual([false, false, true])
  })

  it("starts the next turn on the last one's seed and look, with the best score to beat", () => {
    expect(nextTurn(shot([300, 900, 500]), LAST)).toMatchObject({ seed: 4242, variant: 'night', mode: { scores: [300, 900, 500], beat: 900 } })
  })

  it('goes round again with the order turned round and no seed of its own', () => {
    const again = roundAgain(shot([1, 2, 3], ['ACE', 'BOB', 'CAT']), LAST)
    expect(again).toMatchObject({ variant: 'night', mode: { names: ['ACE', 'BOB', 'CAT'], order: [2, 1, 0], scores: [], beat: 0 } })
    expect(again.seed).toBeUndefined()
  })

  it('ranks by score whatever the order, and shares a place on a tie', () => {
    const board = standings(shot([500, 900, 500, 100], undefined, [3, 2, 1, 0]))
    expect(board.map((s) => [s.place, s.name, s.score])).toEqual([[1, 'CAT', 900], [2, 'DOT', 500], [2, 'BOB', 500], [4, 'ACE', 100]])
  })

  it('says whose score stands between turns', () => {
    expect(toBeatLine(shot([8680]), fmt)).toBe("ACE shot 8,680. That's the one to beat.")
    expect(toBeatLine(shot([8680, 5000]), fmt)).toBe("BOB shot 5,000. ACE's 8,680 still stands.")
    expect(toBeatLine(shot([5000, 5000]), fmt)).toBe('ACE and BOB are level on 5,000. Split them.')
    expect(toBeatLine(shot([0]), fmt)).toBe('Nothing on the board yet. One duck takes the lead.')
  })

  it('calls the winner, a tie, and a round nobody scored in', () => {
    const two = ['ACE', 'BOB']
    expect(verdict(shot([100, 1300], two), fmt)).toEqual({ title: 'BOB Wins!', line: 'By 1,200. Give that one the big bear.' })
    expect(verdict(shot([7, 7, 7], ['ACE', 'BOB', 'CAT']), fmt)).toEqual({ title: 'Dead Heat', line: 'ACE, BOB and CAT share the prize.' })
    expect(verdict(shot([0, 0], two), fmt).title).toBe('Nobody Wins')
  })
})

describe('nameArrow (#2623)', () => {
  it('starts an empty box, turns letters, steps between them and lets go at the ends', () => {
    expect(nameArrow('', 0, 'ArrowUp')).toEqual({ letters: 'AAA', slot: 0 })
    expect(nameArrow('', 0, 'ArrowRight')).toBeNull()
    expect(nameArrow('AB', 2, 'ArrowDown')).toEqual({ letters: 'AA', slot: 1 })
    expect(nameArrow('AB', 0, 'ArrowRight')).toEqual({ letters: 'AB', slot: 1 })
    expect(nameArrow('AB', 1, 'ArrowRight')).toBeNull()
    expect(nameArrow('AB', 0, 'ArrowLeft')).toBeNull()
    expect(nameArrow('AB', 0, 'x')).toBeNull()
  })
})
