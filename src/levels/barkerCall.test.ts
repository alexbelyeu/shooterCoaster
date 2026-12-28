import { describe, expect, it } from 'vitest'
import { getAllLevels, getLevelConfig } from './LevelRegistry'
import { FIRST_RIDE_CALLS_FROM, heardCalls } from './firstRide'
import { rushStages } from './bossRush'
import { RUN_SECONDS } from './pacing'
import { SCORE_VALUES } from './scoring'
import {
  BARKER_CALL, CALL_COLOURS, balloonColour, balloonPoints, barkerCallBonus, barkerCallsEnd, barkerSchedule, boardAt,
  callFollower, callIndexAt, callLine, levelCalls, tellLine,
} from './barkerCall'

const level1 = getLevelConfig('level1')!
const end = barkerCallsEnd(level1, RUN_SECONDS)

describe("the Barker's Call (#1367)", () => {
  it('stops at the Golden Blimp\'s tell: 40 s less its 2 s', () => {
    expect(level1.boss).toEqual({ type: 'goldenBlimp', at: 40 })
    expect(end).toBe(38)
  })

  it('calls every 6 s from 3 s, back to back until the boss, never the same colour twice running', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const calls = barkerSchedule(seed, end)
      expect(calls.map((c) => c.from)).toEqual([3, 9, 15, 21, 27, 33])
      expect(calls[calls.length - 1].to).toBe(end)
      for (let i = 1; i < calls.length; i++) {
        expect(calls[i].from).toBe(calls[i - 1].to)
        expect(calls[i].colour).not.toBe(calls[i - 1].colour)
      }
      for (const c of calls) expect(c.colour >= 0 && c.colour < CALL_COLOURS).toBe(true)
    }
  })

  it('is seeded: one seed calls the same game on every machine (a Daily), other seeds other games', () => {
    const a = barkerSchedule(1337, end).map((c) => c.colour)
    barkerSchedule(7, end)
    expect(barkerSchedule(1337, end).map((c) => c.colour)).toEqual(a)
    const games = new Set(Array.from({ length: 50 }, (_, s) => barkerSchedule(s, end).map((c) => c.colour).join()))
    expect(games.size).toBeGreaterThan(40)
    // Every colour gets called over many runs.
    const called = new Set(Array.from({ length: 50 }, (_, s) => barkerSchedule(s, end).map((c) => c.colour)).flat())
    expect(called.size).toBe(CALL_COLOURS)
  })

  it('pays double on the called colour only, and nothing extra before the first call or after the last', () => {
    const calls = barkerSchedule(42, end)
    const balloon = SCORE_VALUES.balloon
    for (const c of calls) {
      for (let colour = 0; colour < CALL_COLOURS; colour++) {
        const want = colour === c.colour ? balloon * BARKER_CALL.multiplier : balloon
        expect(balloonPoints(calls, colour, c.from)).toBe(want)
        expect(balloonPoints(calls, colour, c.to - 0.01)).toBe(want)
      }
    }
    for (let colour = 0; colour < CALL_COLOURS; colour++) {
      expect(balloonPoints(calls, colour, 2.9)).toBe(balloon)
      expect(balloonPoints(calls, colour, end)).toBe(balloon)
    }
    expect(callIndexAt(calls, 10)).toBe(1)
  })

  it('turns the board a second before each call, the old call still paying', () => {
    const calls = barkerSchedule(5, end)
    expect(boardAt(calls, 1)).toEqual({ now: null, next: null, index: -1 })
    expect(boardAt(calls, 2)).toEqual({ now: null, next: calls[0], index: -1 })
    expect(boardAt(calls, 7.5)).toEqual({ now: calls[0], next: null, index: 0 })
    expect(boardAt(calls, 8)).toEqual({ now: calls[0], next: calls[1], index: 0 })
    expect(boardAt(calls, 37.5)).toEqual({ now: calls[5], next: null, index: 5 })
    expect(boardAt(calls, end).now).toBeNull()
  })

  it("shows a first ride its calls from 21 s, the first with its tell and its full line (#2966)", () => {
    const calls = levelCalls(level1, 5, RUN_SECONDS)!
    expect(heardCalls(calls, false)).toBe(calls)
    const heard = heardCalls(calls, true)
    expect(heard).toEqual(calls.slice(3))
    for (let t = 0; t < FIRST_RIDE_CALLS_FROM; t += 0.25) expect(boardAt(heard, t)).toEqual({ now: null, next: null, index: -1 })
    expect(boardAt(heard, 20)).toEqual({ now: null, next: calls[3], index: -1 })
    expect(boardAt(heard, 21)).toEqual({ now: calls[3], next: null, index: 0 })
  })

  it("colours each wave round the wheel: every colour in every wave, the called one at most a quarter of it", () => {
    let id = 0
    for (const wave of level1.enemies) {
      const colours = Array.from({ length: wave.count }, () => balloonColour(id++))
      expect(wave.count).toBeGreaterThanOrEqual(CALL_COLOURS)
      for (let c = 0; c < CALL_COLOURS; c++) {
        const share = colours.filter((x) => x === c).length / wave.count
        expect(share).toBeGreaterThan(0)
        expect(share).toBeLessThanOrEqual(0.25)
      }
    }
    expect(balloonColour(7)).toBe(2)
  })

  it('calls nothing in a Boss Rush stage: it starts at the boss, after the last call began (#1425)', () => {
    const stage = rushStages(getAllLevels()).find((s) => s.levelId === 'level1')!
    expect(callIndexAt(barkerSchedule(1, end), stage.startAt)).toBeGreaterThanOrEqual(0)
    for (const seed of [1, 42, 1337]) {
      const calls = levelCalls(level1, seed, RUN_SECONDS, stage.startAt)!
      expect(calls).toEqual([])
      const follow = callFollower(calls, stage.startAt)
      for (let t = stage.startAt; t < RUN_SECONDS; t += 0.25) expect(follow(t)).toBeNull()
    }
  })

  it('rings the bell as each call begins, never on mount for the one already paying', () => {
    const calls = levelCalls(level1, 9, RUN_SECONDS)!
    const rung: number[] = []
    const follow = callFollower(calls, 0)
    for (let t = 0; t < RUN_SECONDS; t += 1 / 60) {
      const call = follow(t)
      if (call) rung.push(call.from)
    }
    expect(rung).toEqual(calls.map((c) => c.from))
    const midCall = callFollower(calls, calls[1].from + 1)
    expect(midCall(calls[1].from + 1.5)).toBeNull()
    expect(midCall(calls[2].from)).toBe(calls[2])
  })

  it("adds a fifth of the balloons' base to maxScore, balloon animals' loose ones included, and only level 1 calls", () => {
    expect(barkerCallBonus(level1.enemies)).toBe(((140 + 30) * 13) / 5)
    expect(levelCalls(level1, 1, RUN_SECONDS)).toHaveLength(6)
    expect(levelCalls(getLevelConfig('level2'), 1, RUN_SECONDS)).toBeNull()
    expect(levelCalls(undefined, 1, RUN_SECONDS)).toBeNull()
  })

  it('speaks like the showman', () => {
    expect(callLine(0, 0)).toBe('Reds pay double!')
    expect(callLine(3, 2)).toBe('Blues now!')
    expect(tellLine(1)).toBe('Yellows next!')
  })
})
